import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import express from "express";
import multer from "multer";
import pool from "../lib/db.js";
import { initDatabase } from "./init-db.js";
import {
  createSessionToken,
  hashPassword,
  SESSION_COOKIE_NAME,
  verifySessionToken,
} from "../lib/session-token.js";

const app = express();
const imageMimeTypes = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
};
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 2 * 1024 * 1024 },
  fileFilter(_request, file, callback) {
    if (!Object.hasOwn(imageMimeTypes, file.mimetype)) {
      const error = new Error("Gambar harus berformat JPG, PNG, atau WebP.");
      error.status = 400;
      callback(error);
      return;
    }
    callback(null, true);
  },
});
const uploadDirectory = path.resolve(
  process.env.UPLOAD_DIR || path.join(process.cwd(), "backend", "uploads"),
);
const bundledUploads = path.join(process.cwd(), "public", "uploads");

app.disable("x-powered-by");
app.use(express.json({ limit: "100kb" }));

function parseDateOnly(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const timestamp = Date.UTC(year, month - 1, day);
  const parsed = new Date(timestamp);

  if (
    parsed.getUTCFullYear() !== year ||
    parsed.getUTCMonth() !== month - 1 ||
    parsed.getUTCDate() !== day
  ) {
    return null;
  }

  return timestamp;
}

function requireRole(roles) {
  return (request, response, next) => {
    const cookie = (request.headers.cookie || "")
      .split(";")
      .map((part) => part.trim())
      .find((part) => part.startsWith(`${SESSION_COOKIE_NAME}=`));
    const token = cookie?.slice(SESSION_COOKIE_NAME.length + 1);
    const session = verifySessionToken(token);

    if (!session) {
      response.status(401).json({ error: "Silakan masuk terlebih dahulu." });
      return;
    }
    if (!roles.includes(session.role)) {
      response.status(403).json({ error: "Akses ditolak." });
      return;
    }

    request.session = session;
    next();
  };
}

function asyncHandler(handler) {
  return (request, response, next) =>
    Promise.resolve(handler(request, response, next)).catch(next);
}

function imageExtension(mimeType) {
  return imageMimeTypes[mimeType];
}

async function saveImage(file) {
  if (!file) return null;
  const extension = imageExtension(file.mimetype);
  if (!extension) {
    const error = new Error("Gambar harus berformat JPG, PNG, atau WebP.");
    error.status = 400;
    throw error;
  }

  await fs.mkdir(uploadDirectory, { recursive: true });
  const filename = `${crypto.randomUUID()}${extension}`;
  await fs.writeFile(path.join(uploadDirectory, filename), file.buffer);
  return `/uploads/${filename}`;
}

async function getRoomsWithTodayStatus() {
  const [rooms] = await pool.execute(
    `SELECT r.id, r.nomor, r.tipe, r.harga, r.gambar,
            CASE WHEN EXISTS (
              SELECT 1
              FROM bookings b
              WHERE b.room_id = r.id
                AND b.status IN ('dipesan', 'checkin')
                AND b.checkin <= CURDATE()
                AND b.checkout > CURDATE()
            ) THEN 1 ELSE 0 END AS occupied_today
     FROM rooms r
     ORDER BY r.nomor`,
  );
  return rooms;
}

app.get(
  "/health",
  asyncHandler(async (_request, response) => {
    await pool.query("SELECT 1");
    response.json({ status: "ok" });
  }),
);

app.get(
  "/uploads/:filename",
  (request, response) => {
    const { filename } = request.params;
    if (
      !/^[\w-]+\.(?:jpe?g|png|webp)$/i.test(filename) ||
      filename !== path.basename(filename)
    ) {
      response.status(400).end();
      return;
    }

    response.sendFile(path.join(uploadDirectory, filename), (error) => {
      if (!error) return;
      response.sendFile(path.join(bundledUploads, filename), (fallbackError) => {
        if (fallbackError && !response.headersSent) {
          response.status(fallbackError.statusCode || 404).end();
        }
      });
    });
  },
);

app.get(
  "/api/rooms",
  asyncHandler(async (_request, response) => {
    const [rooms] = await pool.execute(
      "SELECT id, nomor, tipe, harga, gambar FROM rooms ORDER BY nomor",
    );
    response.json({ rooms });
  }),
);

app.post(
  "/api/auth/login",
  asyncHandler(async (request, response) => {
    const username = String(request.body?.username || "").trim();
    const password = String(request.body?.password || "");
    if (!username || !password) {
      response.status(400).json({
        error: "Nama pengguna dan kata sandi wajib diisi.",
      });
      return;
    }

    const [users] = await pool.execute(
      "SELECT id, username, password, role FROM users WHERE username = ? LIMIT 1",
      [username],
    );
    const user = users[0];
    if (!user || user.password !== hashPassword(password)) {
      response.status(401).json({
        error: "Nama pengguna atau kata sandi salah.",
      });
      return;
    }

    const session = {
      id: user.id,
      username: user.username,
      role: user.role,
    };
    response.json({
      token: createSessionToken(session),
      session,
    });
  }),
);

app.get(
  "/api/admin/dashboard",
  requireRole(["admin"]),
  asyncHandler(async (_request, response) => {
    const [rooms, [users]] = await Promise.all([
      getRoomsWithTodayStatus(),
      pool.execute("SELECT id, username, role FROM users ORDER BY id"),
    ]);
    response.json({ rooms, users });
  }),
);

app.post(
  "/api/admin/rooms",
  requireRole(["admin"]),
  upload.single("gambar"),
  asyncHandler(async (request, response) => {
    const nomor = String(request.body?.nomor || "").trim();
    const tipe = String(request.body?.tipe || "").trim();
    const harga = Number(request.body?.harga);
    if (!nomor || !tipe || !Number.isInteger(harga) || harga < 0) {
      response.status(400).json({
        error: "Nomor, tipe, dan harga kamar wajib diisi.",
      });
      return;
    }

    const imagePath = await saveImage(request.file);
    try {
      await pool.execute(
        "INSERT INTO rooms (nomor, tipe, harga, gambar) VALUES (?, ?, ?, ?)",
        [nomor, tipe, harga, imagePath],
      );
    } catch (error) {
      if (error.code !== "ER_DUP_ENTRY") throw error;
      response.status(409).json({ error: "Nomor kamar sudah digunakan." });
      return;
    }
    response.status(201).json({ status: "created" });
  }),
);

app.post(
  "/api/admin/rooms/:id/image",
  requireRole(["admin"]),
  upload.single("gambar"),
  asyncHandler(async (request, response) => {
    const roomId = Number(request.params.id);
    if (!Number.isInteger(roomId) || roomId <= 0) {
      response.status(400).json({ error: "Kamar tidak valid." });
      return;
    }

    if (!request.file) {
      response.status(400).json({
        error: "Pilih foto kamar terlebih dahulu.",
      });
      return;
    }
    const imagePath = await saveImage(request.file);
    const [result] = await pool.execute(
      "UPDATE rooms SET gambar = ? WHERE id = ?",
      [imagePath, roomId],
    );
    if (result.affectedRows === 0) {
      response.status(404).json({ error: "Kamar tidak ditemukan." });
      return;
    }
    response.json({ status: "updated" });
  }),
);

app.post(
  "/api/admin/users",
  requireRole(["admin"]),
  asyncHandler(async (request, response) => {
    const username = String(request.body?.username || "").trim();
    const password = String(request.body?.password || "");
    const role = String(request.body?.role || "");
    if (!username || !password || !["admin", "resepsionis", "manager"].includes(role)) {
      response.status(400).json({
        error: "Lengkapi nama pengguna, kata sandi, dan role.",
      });
      return;
    }

    try {
      await pool.execute(
        "INSERT INTO users (username, password, role) VALUES (?, ?, ?)",
        [username, hashPassword(password), role],
      );
    } catch (error) {
      if (error.code !== "ER_DUP_ENTRY") throw error;
      response.status(409).json({ error: "Nama pengguna sudah digunakan." });
      return;
    }
    response.status(201).json({ status: "created" });
  }),
);

app.get(
  "/api/receptionist/dashboard",
  requireRole(["resepsionis"]),
  asyncHandler(async (_request, response) => {
    const [rooms, [[databaseDate]], [bookings]] = await Promise.all([
      getRoomsWithTodayStatus(),
      pool.query("SELECT DATE_FORMAT(CURDATE(), '%Y-%m-%d') AS today"),
      pool.execute(
        `SELECT b.id, b.tamu, b.checkin, b.checkout, b.total, b.status,
                r.nomor, r.tipe, r.gambar
         FROM bookings b
         JOIN rooms r ON r.id = b.room_id
         ORDER BY b.id DESC`,
      ),
    ]);
    response.json({ rooms, databaseDate, bookings });
  }),
);

app.post(
  "/api/receptionist/bookings",
  requireRole(["resepsionis"]),
  asyncHandler(async (request, response) => {
    const tamu = String(request.body?.tamu || "").trim();
    const roomId = Number(request.body?.room_id);
    const checkin = String(request.body?.checkin || "");
    const checkout = String(request.body?.checkout || "");
    const checkinTime = parseDateOnly(checkin);
    const checkoutTime = parseDateOnly(checkout);

    if (
      !tamu ||
      tamu.length > 100 ||
      !Number.isInteger(roomId) ||
      roomId <= 0 ||
      checkinTime === null ||
      checkoutTime === null
    ) {
      response.status(400).json({
        error: "Lengkapi semua data pemesanan.",
      });
      return;
    }
    if (checkoutTime <= checkinTime) {
      response.status(400).json({
        error: "Tanggal check-out harus setelah tanggal check-in.",
      });
      return;
    }

    const connection = await pool.getConnection();
    let bookingError = null;
    try {
      await connection.beginTransaction();
      const [rooms] = await connection.execute(
        "SELECT id, harga FROM rooms WHERE id = ? FOR UPDATE",
        [roomId],
      );

      if (rooms.length === 0) {
        bookingError = "Kamar tidak ditemukan.";
      } else {
        const [[todayRow]] = await connection.query(
          "SELECT DATE_FORMAT(CURDATE(), '%Y-%m-%d') AS today",
        );
        if (checkin < todayRow.today) {
          bookingError = "Tanggal check-in tidak boleh di masa lalu.";
        } else {
          const [occupiedToday] = await connection.execute(
            `SELECT id FROM bookings
             WHERE room_id = ? AND status IN ('dipesan', 'checkin')
               AND checkin <= CURDATE() AND checkout > CURDATE()
             LIMIT 1`,
            [roomId],
          );
          if (occupiedToday.length > 0) {
            bookingError = "Kamar sedang terisi hari ini.";
          } else {
            const [conflicts] = await connection.execute(
              `SELECT id FROM bookings
               WHERE room_id = ? AND status IN ('dipesan', 'checkin')
                 AND checkin < ? AND checkout > ?
               LIMIT 1 FOR UPDATE`,
              [roomId, checkout, checkin],
            );
            if (conflicts.length > 0) {
              bookingError =
                "Tanggal bentrok dengan pemesanan lain untuk kamar ini.";
            } else {
              const nights = (checkoutTime - checkinTime) / 86400000;
              const total = nights * Number(rooms[0].harga);
              await connection.execute(
                `INSERT INTO bookings (tamu, room_id, checkin, checkout, total, status)
                 VALUES (?, ?, ?, ?, ?, 'dipesan')`,
                [tamu, roomId, checkin, checkout, total],
              );
            }
          }
        }
      }

      if (bookingError) {
        await connection.rollback();
      } else {
        await connection.commit();
      }
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }

    if (bookingError) {
      response.status(400).json({ error: bookingError });
      return;
    }
    response.status(201).json({ status: "created" });
  }),
);

app.post(
  "/api/receptionist/bookings/:id/status",
  requireRole(["resepsionis"]),
  asyncHandler(async (request, response) => {
    const bookingId = Number(request.params.id);
    const action = String(request.body?.action || "");
    const transitions = {
      checkin: { from: ["dipesan"], to: "checkin" },
      checkout: { from: ["checkin"], to: "checkout" },
      cancel: { from: ["dipesan", "checkin"], to: "dibatalkan" },
    };
    const transition = Object.prototype.hasOwnProperty.call(transitions, action)
      ? transitions[action]
      : null;
    if (!Number.isInteger(bookingId) || bookingId <= 0 || !transition) {
      response.status(400).json({
        error: "Permintaan status pemesanan tidak valid.",
      });
      return;
    }

    const connection = await pool.getConnection();
    let statusError = null;
    try {
      await connection.beginTransaction();
      const [bookings] = await connection.execute(
        "SELECT status, checkin, checkout FROM bookings WHERE id = ? FOR UPDATE",
        [bookingId],
      );
      if (bookings.length === 0) {
        statusError = "Pemesanan tidak ditemukan.";
      } else if (!transition.from.includes(bookings[0].status)) {
        statusError =
          "Status pemesanan tidak dapat diubah dengan aksi tersebut.";
      } else if (action === "checkin") {
        const [[todayRow]] = await connection.query(
          "SELECT DATE_FORMAT(CURDATE(), '%Y-%m-%d') AS today",
        );
        if (bookings[0].checkin > todayRow.today) {
          statusError =
            "Check-in belum bisa diproses sebelum tanggal check-in.";
        } else if (bookings[0].checkout <= todayRow.today) {
          statusError = "Tanggal check-out pemesanan sudah lewat.";
        }
      }

      if (!statusError && bookings.length > 0) {
        await connection.execute(
          "UPDATE bookings SET status = ? WHERE id = ?",
          [transition.to, bookingId],
        );
      }
      if (statusError) {
        await connection.rollback();
      } else {
        await connection.commit();
      }
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }

    if (statusError) {
      response.status(400).json({ error: statusError });
      return;
    }
    response.json({ status: "updated" });
  }),
);

app.get(
  "/api/manager/dashboard",
  requireRole(["manager"]),
  asyncHandler(async (_request, response) => {
    const [[summary]] = await pool.query(
      `SELECT
         COALESCE(SUM(CASE WHEN status = 'checkout' THEN total ELSE 0 END), 0) AS pendapatan,
         COUNT(*) AS total_pemesanan,
         COALESCE(SUM(CASE WHEN status = 'checkout' THEN 1 ELSE 0 END), 0) AS selesai
       FROM bookings`,
    );
    const [roomReport] = await pool.execute(
      `SELECT r.nomor, r.tipe,
              COUNT(b.id) AS pemesanan,
              COALESCE(SUM(CASE WHEN b.status = 'checkout' THEN b.total ELSE 0 END), 0) AS pendapatan
       FROM rooms r
       LEFT JOIN bookings b ON b.room_id = r.id
       GROUP BY r.id, r.nomor, r.tipe
       ORDER BY pendapatan DESC`,
    );
    const [bookings] = await pool.execute(
      `SELECT b.id, b.tamu, b.checkin, b.checkout, b.total, b.status,
              r.nomor, r.tipe
       FROM bookings b
       JOIN rooms r ON r.id = b.room_id
       ORDER BY b.id DESC
       LIMIT 50`,
    );
    const rooms = await getRoomsWithTodayStatus();
    response.json({ summary, roomReport, bookings, rooms });
  }),
);

app.use((error, _request, response, _next) => {
  if (error.code === "LIMIT_FILE_SIZE") {
    response.status(413).json({
      error: "Ukuran gambar maksimal 2 MB.",
    });
    return;
  }
  if (error.status) {
    response.status(error.status).json({ error: error.message });
    return;
  }

  console.error("API request failed:", error.code || error.name || "Error");
  response.status(500).json({ error: "Terjadi kesalahan pada server." });
});

await initDatabase();

const port = Number(process.env.PORT || 4000);
const server = app.listen(port, "0.0.0.0", () => {
  console.log(`Hotel API listening on port ${port}`);
});

for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => {
    server.close(() => {
      pool.end().finally(() => process.exit(0));
    });
  });
}
