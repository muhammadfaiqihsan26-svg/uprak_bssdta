import crypto from "node:crypto";
import { cookies } from "next/headers";
import pool from "./db";

const COOKIE_NAME = "hotel_session";
const SESSION_SECRET =
  process.env.SESSION_SECRET || "hotel-booking-local-development-secret";

function base64url(value) {
  return Buffer.from(value).toString("base64url");
}

function sign(payload) {
  return crypto
    .createHmac("sha256", SESSION_SECRET)
    .update(payload)
    .digest("base64url");
}

export function md5(value) {
  return crypto.createHash("md5").update(value).digest("hex");
}

export function createSessionCookie(session) {
  const payload = base64url(
    JSON.stringify({
      ...session,
      exp: Math.floor(Date.now() / 1000) + 8 * 60 * 60,
    }),
  );
  return `${payload}.${sign(payload)}`;
}

export async function getSession() {
  const cookieStore = await cookies();
  const cookie = cookieStore.get(COOKIE_NAME)?.value;
  if (!cookie) return null;

  const separator = cookie.lastIndexOf(".");
  if (separator < 1) return null;

  const payload = cookie.slice(0, separator);
  const signature = cookie.slice(separator + 1);
  const expected = sign(payload);

  const signatureBuffer = Buffer.from(signature);
  const expectedBuffer = Buffer.from(expected);
  if (
    signatureBuffer.length !== expectedBuffer.length ||
    !crypto.timingSafeEqual(signatureBuffer, expectedBuffer)
  ) {
    return null;
  }

  try {
    const session = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    if (!session.exp || session.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    if (!["admin", "resepsionis", "manager"].includes(session.role)) {
      return null;
    }
    return session;
  } catch {
    return null;
  }
}

export async function requireRole(roles) {
  const session = await getSession();
  if (!session || !roles.includes(session.role)) {
    throw new Error("Akses ditolak");
  }
  return session;
}

export async function findUser(username) {
  const [rows] = await pool.execute(
    "SELECT id, username, password, role FROM users WHERE username = ? LIMIT 1",
    [username],
  );
  return rows[0] || null;
}

export async function logoutCookie() {
  const cookieStore = await cookies();
  cookieStore.delete(COOKIE_NAME);
}

export { COOKIE_NAME };
