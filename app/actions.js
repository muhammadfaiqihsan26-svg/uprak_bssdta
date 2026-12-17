"use server";

import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import pool from "../lib/db";
import {
  COOKIE_NAME,
  createSessionCookie,
  findUser,
  md5,
  requireRole,
  logoutCookie,
} from "../lib/auth";

async function saveRoomImage(file, returnPath, required = false) {
  if (!file || typeof file === "string" || file.size === 0) {
    if (required) {
      redirect(`${returnPath}?error=Pilih%20foto%20kamar%20terlebih%20dahulu.`);
    }
    return null;
  }

  const allowed = {
    "image/jpeg": ".jpg",
    "image/png": ".png",
    "image/webp": ".webp",
  };
  const extension = Object.prototype.hasOwnProperty.call(allowed, file.type)
    ? allowed[file.type]
    : null;
  if (!extension) {
    redirect(`${returnPath}?error=Gambar%20harus%20berformat%20JPG%2C%20PNG%2C%20atau%20WebP.`);
  }
  if (file.size > 2 * 1024 * 1024) {
    redirect(`${returnPath}?error=Ukuran%20gambar%20maksimal%202%20MB.`);
  }

  const uploadDir = path.join(process.cwd(), "public", "uploads");
  await fs.mkdir(uploadDir, { recursive: true });
  const filename = `${crypto.randomUUID()}${extension}`;
  await fs.writeFile(
    path.join(uploadDir, filename),
    Buffer.from(await file.arrayBuffer()),
  );
  return `/uploads/${filename}`;
}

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

export async function login(formData) {
  const username = String(formData.get("username") || "").trim();
  const password = String(formData.get("password") || "");

  if (!username || !password) {
    redirect("/?error=Nama%20pengguna%20dan%20kata%20sandi%20wajib%20diisi.");
  }

  const user = await findUser(username);
  if (!user || user.password !== md5(password)) {
    redirect("/?error=Nama%20pengguna%20atau%20kata%20sandi%20salah.");
  }

  const cookieStore = await cookies();
  cookieStore.set(
    COOKIE_NAME,
    createSessionCookie({
      id: user.id,
      username: user.username,
      role: user.role,
    }),
    {
      httpOnly: true,
      sameSite: "lax",
      secure: false,
      path: "/",
      maxAge: 8 * 60 * 60,
    },
  );

  redirect(`/${user.role}`);
}

export async function logout() {
  await logoutCookie();
  redirect("/");
}

export async function addRoom(formData) {
  await requireRole(["admin"]);

  const nomor = String(formData.get("nomor") || "").trim();
  const tipe = String(formData.get("tipe") || "").trim();
  const harga = Number(formData.get("harga"));

  if (!nomor || !tipe || !Number.isInteger(harga) || harga < 0) {
    redirect("/admin?error=Nomor%2C%20tipe%2C%20dan%20harga%20kamar%20wajib%20diisi.");
  }

  const imagePath = await saveRoomImage(formData.get("gambar"), "/admin");

  try {
    await pool.execute(
      "INSERT INTO rooms (nomor, tipe, harga, gambar) VALUES (?, ?, ?, ?)",
      [nomor, tipe, harga, imagePath],
    );
  } catch (error) {
    if (error.code === "ER_DUP_ENTRY") {
      redirect("/admin?error=Nomor%20kamar%20sudah%20digunakan.");
    }
    throw error;
  }

  revalidatePath("/");
  revalidatePath("/admin");
  revalidatePath("/resepsionis");
  redirect("/admin?success=Kamar%20berhasil%20ditambahkan.");
}

export async function updateRoomImage(formData) {
  await requireRole(["admin"]);

  const roomId = Number(formData.get("room_id"));
  if (!Number.isInteger(roomId) || roomId <= 0) {
    redirect("/admin?error=Kamar%20tidak%20valid.");
  }

  const imagePath = await saveRoomImage(formData.get("gambar"), "/admin", true);
  const [result] = await pool.execute(
    "UPDATE rooms SET gambar = ? WHERE id = ?",
    [imagePath, roomId],
  );
  if (result.affectedRows === 0) {
    redirect("/admin?error=Kamar%20tidak%20ditemukan.");
  }

  revalidatePath("/");
  revalidatePath("/admin");
  revalidatePath("/resepsionis");
  revalidatePath("/manager");
  redirect("/admin?success=Foto%20kamar%20berhasil%20diperbarui.");
}

export async function addUser(formData) {
  await requireRole(["admin"]);

  const username = String(formData.get("username") || "").trim();
  const password = String(formData.get("password") || "");
  const role = String(formData.get("role") || "");

  if (!username || !password || !["admin", "resepsionis", "manager"].includes(role)) {
    redirect("/admin?error=Lengkapi%20nama%20pengguna%2C%20kata%20sandi%2C%20dan%20role.");
  }

  try {
    await pool.execute(
      "INSERT INTO users (username, password, role) VALUES (?, ?, ?)",
      [username, md5(password), role],
    );
  } catch (error) {
    if (error.code === "ER_DUP_ENTRY") {
      redirect("/admin?error=Nama%20pengguna%20sudah%20digunakan.");
    }
    throw error;
  }

  revalidatePath("/admin");
  redirect("/admin?success=Pengguna%20berhasil%20ditambahkan.");
}

export async function createBooking(formData) {
  await requireRole(["resepsionis"]);

  const tamu = String(formData.get("tamu") || "").trim();
  const roomId = Number(formData.get("room_id"));
  const checkin = String(formData.get("checkin") || "");
  const checkout = String(formData.get("checkout") || "");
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
    redirect("/resepsionis?error=Lengkapi%20semua%20data%20pemesanan.");
  }
  if (checkoutTime <= checkinTime) {
    redirect("/resepsionis?error=Tanggal%20check-out%20harus%20setelah%20tanggal%20check-in.");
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
            bookingError = "Tanggal bentrok dengan pemesanan lain untuk kamar ini.";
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
    redirect(`/resepsionis?error=${encodeURIComponent(bookingError)}`);
  }

  revalidatePath("/resepsionis");
  revalidatePath("/manager");
  redirect("/resepsionis?success=Pemesanan%20berhasil%20dibuat.");
}

export async function updateBookingStatus(formData) {
  await requireRole(["resepsionis"]);

  const bookingId = Number(formData.get("booking_id"));
  const action = String(formData.get("action") || "");
  const transitions = {
    checkin: { from: ["dipesan"], to: "checkin" },
    checkout: { from: ["checkin"], to: "checkout" },
    cancel: { from: ["dipesan", "checkin"], to: "dibatalkan" },
  };
  const transition = Object.prototype.hasOwnProperty.call(transitions, action)
    ? transitions[action]
    : null;
  if (!Number.isInteger(bookingId) || bookingId <= 0 || !transition) {
    redirect("/resepsionis?error=Permintaan%20status%20pemesanan%20tidak%20valid.");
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
      statusError = "Status pemesanan tidak dapat diubah dengan aksi tersebut.";
    } else if (action === "checkin") {
      const [[todayRow]] = await connection.query(
        "SELECT DATE_FORMAT(CURDATE(), '%Y-%m-%d') AS today",
      );
      if (bookings[0].checkin > todayRow.today) {
        statusError = "Check-in belum bisa diproses sebelum tanggal check-in.";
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
    redirect(`/resepsionis?error=${encodeURIComponent(statusError)}`);
  }

  revalidatePath("/resepsionis");
  revalidatePath("/manager");
  redirect("/resepsionis?success=Status%20pemesanan%20berhasil%20diperbarui.");
}
