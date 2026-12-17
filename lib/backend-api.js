import { cookies } from "next/headers";
import { COOKIE_NAME } from "./auth";

function getBackendUrl() {
  const url = process.env.BACKEND_API_URL;
  if (url) return url.replace(/\/+$/, "");
  if (process.env.NODE_ENV === "production") {
    throw new Error("BACKEND_API_URL must be configured in production.");
  }
  return "http://127.0.0.1:4000";
}

export async function backendRequest(path, options = {}) {
  const headers = { Accept: "application/json" };
  const requestOptions = {
    method: options.method || "GET",
    headers,
    cache: "no-store",
  };

  if (options.body !== undefined) {
    if (options.body instanceof FormData) {
      requestOptions.body = options.body;
    } else {
      headers["Content-Type"] = "application/json";
      requestOptions.body = JSON.stringify(options.body);
    }
  }

  if (options.authenticated !== false) {
    const cookieStore = await cookies();
    const sessionCookie = cookieStore.get(COOKIE_NAME)?.value;
    if (sessionCookie) {
      headers.Cookie = `${COOKIE_NAME}=${sessionCookie}`;
    }
  }

  const response = await fetch(`${getBackendUrl()}${path}`, requestOptions);
  let result;
  try {
    result = await response.json();
  } catch {
    throw new Error("Backend mengembalikan respons yang tidak valid.");
  }

  if (!response.ok) {
    throw new Error(result.error || "Permintaan ke backend gagal.");
  }

  return result;
}
