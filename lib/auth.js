import { cookies } from "next/headers";
import {
  SESSION_COOKIE_NAME,
  verifySessionToken,
} from "./session-token";

export async function getSession() {
  const cookieStore = await cookies();
  return verifySessionToken(
    cookieStore.get(SESSION_COOKIE_NAME)?.value,
  );
}

export async function requireRole(roles) {
  const session = await getSession();
  if (!session || !roles.includes(session.role)) {
    throw new Error("Akses ditolak");
  }
  return session;
}

export async function logoutCookie() {
  const cookieStore = await cookies();
  cookieStore.delete(SESSION_COOKIE_NAME);
}

export { SESSION_COOKIE_NAME as COOKIE_NAME };
