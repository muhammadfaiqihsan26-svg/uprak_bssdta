"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { backendRequest } from "../lib/backend-api";
import { COOKIE_NAME, logoutCookie } from "../lib/auth";

function messageFrom(error, fallback) {
  return error instanceof Error ? error.message : fallback;
}

function roomFormData(formData) {
  const body = new FormData();
  for (const name of ["nomor", "tipe", "harga", "room_id"]) {
    const value = formData.get(name);
    if (value !== null) body.append(name, String(value));
  }

  const image = formData.get("gambar");
  if (image && typeof image !== "string" && image.size > 0) {
    body.append("gambar", image);
  }
  return body;
}

async function updateRoomPages() {
  revalidatePath("/");
  revalidatePath("/admin");
  revalidatePath("/resepsionis");
  revalidatePath("/manager");
}

export async function login(formData) {
  const username = String(formData.get("username") || "").trim();
  const password = String(formData.get("password") || "");

  if (!username || !password) {
    redirect("/?error=Nama%20pengguna%20dan%20kata%20sandi%20wajib%20diisi.");
  }

  let result;
  try {
    result = await backendRequest(
      "/api/auth/login",
      { method: "POST", body: { username, password }, authenticated: false },
    );
  } catch (error) {
    redirect(`/?error=${encodeURIComponent(messageFrom(error, "Gagal masuk."))}`);
  }

  const cookieStore = await cookies();
  cookieStore.set(COOKIE_NAME, result.token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 8 * 60 * 60,
  });

  redirect(`/${result.session.role}`);
}

export async function logout() {
  await logoutCookie();
  redirect("/");
}

export async function addRoom(formData) {
  try {
    await backendRequest("/api/admin/rooms", {
      method: "POST",
      body: roomFormData(formData),
    });
  } catch (error) {
    redirect(`/admin?error=${encodeURIComponent(messageFrom(error, "Gagal menambahkan kamar."))}`);
  }

  await updateRoomPages();
  redirect("/admin?success=Kamar%20berhasil%20ditambahkan.");
}

export async function updateRoomImage(formData) {
  const roomId = String(formData.get("room_id") || "");
  const body = roomFormData(formData);

  try {
    await backendRequest(
      `/api/admin/rooms/${encodeURIComponent(roomId)}/image`,
      { method: "POST", body },
    );
  } catch (error) {
    redirect(`/admin?error=${encodeURIComponent(messageFrom(error, "Gagal memperbarui foto kamar."))}`);
  }

  await updateRoomPages();
  redirect("/admin?success=Foto%20kamar%20berhasil%20diperbarui.");
}

export async function addUser(formData) {
  const body = {
    username: String(formData.get("username") || "").trim(),
    password: String(formData.get("password") || ""),
    role: String(formData.get("role") || ""),
  };

  try {
    await backendRequest("/api/admin/users", { method: "POST", body });
  } catch (error) {
    redirect(`/admin?error=${encodeURIComponent(messageFrom(error, "Gagal menambahkan pengguna."))}`);
  }

  revalidatePath("/admin");
  redirect("/admin?success=Pengguna%20berhasil%20ditambahkan.");
}

export async function createBooking(formData) {
  const body = {
    tamu: String(formData.get("tamu") || "").trim(),
    room_id: String(formData.get("room_id") || ""),
    checkin: String(formData.get("checkin") || ""),
    checkout: String(formData.get("checkout") || ""),
  };

  try {
    await backendRequest("/api/receptionist/bookings", { method: "POST", body });
  } catch (error) {
    redirect(`/resepsionis?error=${encodeURIComponent(messageFrom(error, "Gagal membuat pemesanan."))}`);
  }

  revalidatePath("/resepsionis");
  revalidatePath("/manager");
  redirect("/resepsionis?success=Pemesanan%20berhasil%20dibuat.");
}

export async function updateBookingStatus(formData) {
  const bookingId = String(formData.get("booking_id") || "");
  const action = String(formData.get("action") || "");

  try {
    await backendRequest(
      `/api/receptionist/bookings/${encodeURIComponent(bookingId)}/status`,
      { method: "POST", body: { action } },
    );
  } catch (error) {
    redirect(`/resepsionis?error=${encodeURIComponent(messageFrom(error, "Gagal memperbarui status pemesanan."))}`);
  }

  revalidatePath("/resepsionis");
  revalidatePath("/manager");
  redirect("/resepsionis?success=Status%20pemesanan%20berhasil%20diperbarui.");
}
