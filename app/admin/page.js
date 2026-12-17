import { redirect } from "next/navigation";
import pool from "../../lib/db";
import { getRoomsWithTodayStatus } from "../../lib/rooms";
import { requireRole } from "../../lib/auth";
import { addRoom, addUser } from "../actions";
import DashboardNav from "../components/DashboardNav";
import RoomList from "../components/RoomList";

export default async function AdminPage({ searchParams }) {
  let session;
  try {
    session = await requireRole(["admin"]);
  } catch {
    redirect("/");
  }

  const params = await searchParams;
  const rooms = await getRoomsWithTodayStatus();
  const [users] = await pool.execute(
    "SELECT id, username, role FROM users ORDER BY id",
  );

  return (
    <div className="dashboardPage">
      <DashboardNav
        session={session}
        links={[
          { href: "/", label: "Beranda" },
          { href: "/admin", label: "Admin" },
        ]}
      />
      <main className="dashboardMain">
        <div className="heading">
          <div>
            <h1>Administrasi Hotel</h1>
            <p>Kelola kamar dan pengguna sistem.</p>
          </div>
        </div>

        {params?.success && (
          <div className="message success">{params.success}</div>
        )}
        {params?.error && (
          <div className="message error">{params.error}</div>
        )}

        <div className="dashboardGrid">
          <div>
            <section className="card">
              <h2>Tambah kamar</h2>
              <form action={addRoom} className="form">
                <label htmlFor="nomor">Nomor kamar</label>
                <input id="nomor" name="nomor" required />
                <label htmlFor="tipe">Tipe kamar</label>
                <input id="tipe" name="tipe" required />
                <label htmlFor="harga">Harga per malam</label>
                <input id="harga" name="harga" type="number" min="0" required />
                <label htmlFor="gambar">Gambar kamar</label>
                <input id="gambar" name="gambar" type="file" accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp" />
                <button type="submit">Tambahkan kamar</button>
              </form>
            </section>

            <section className="card stackGap">
              <h2>Tambah pengguna</h2>
              <form action={addUser} className="form">
                <label htmlFor="username">Nama pengguna</label>
                <input id="username" name="username" required />
                <label htmlFor="password">Kata sandi</label>
                <input id="password" name="password" type="password" required />
                <label htmlFor="role">Role</label>
                <select id="role" name="role" required>
                  <option value="">Pilih role</option>
                  <option value="admin">Admin</option>
                  <option value="resepsionis">Resepsionis</option>
                  <option value="manager">Manager</option>
                </select>
                <button type="submit">Tambahkan pengguna</button>
              </form>
            </section>
          </div>

          <RoomList rooms={rooms} canChangePhoto />
        </div>

        <section className="tableWrap stackGap">
          <table className="table">
            <thead><tr><th>ID</th><th>Nama pengguna</th><th>Role</th></tr></thead>
            <tbody>
              {users.map((user) => (
                <tr key={user.id}>
                  <td>{user.id}</td>
                  <td>{user.username}</td>
                  <td><span className="status">{user.role}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      </main>
    </div>
  );
}
