import { redirect } from "next/navigation";
import pool from "../../lib/db";
import { getRoomsWithTodayStatus } from "../../lib/rooms";
import { requireRole } from "../../lib/auth";
import { createBooking, updateBookingStatus } from "../actions";
import DashboardNav from "../components/DashboardNav";
import RoomImage from "../components/RoomImage";
import RoomList from "../components/RoomList";

export default async function ResepsionisPage({ searchParams }) {
  let session;
  try {
    session = await requireRole(["resepsionis"]);
  } catch {
    redirect("/");
  }

  const params = await searchParams;
  const rooms = await getRoomsWithTodayStatus();
  const availableRooms = rooms.filter((room) => Number(room.occupied_today) === 0);
  const [[databaseDate]] = await pool.query(
    "SELECT DATE_FORMAT(CURDATE(), '%Y-%m-%d') AS today",
  );
  const [bookings] = await pool.execute(
    `SELECT b.id, b.tamu, b.checkin, b.checkout, b.total, b.status,
            r.nomor, r.tipe, r.gambar
     FROM bookings b
     JOIN rooms r ON r.id = b.room_id
     ORDER BY b.id DESC`,
  );

  return (
    <div className="dashboardPage">
      <DashboardNav
        session={session}
        links={[
          { href: "/", label: "Beranda" },
          { href: "/resepsionis", label: "Pemesanan" },
        ]}
      />
      <main className="dashboardMain">
        <div className="heading">
          <div>
            <h1>Pemesanan & Operasional</h1>
            <p>Kelola kedatangan, keberangkatan, dan status kamar.</p>
          </div>
        </div>

        {params?.success && (
          <div className="message success">{params.success}</div>
        )}
        {params?.error && (
          <div className="message error">{params.error}</div>
        )}

        <div className="dashboardGridWide">
          <section className="card">
            <h2>Buat pemesanan</h2>
            <form action={createBooking} className="form">
              <label htmlFor="tamu">Nama tamu</label>
              <input id="tamu" name="tamu" required />
              <label htmlFor="room_id">Kamar</label>
              <select id="room_id" name="room_id" required>
                <option value="">
                  {availableRooms.length ? "Pilih kamar tersedia" : "Tidak ada kamar tersedia hari ini"}
                </option>
                {availableRooms.map((room) => (
                  <option key={room.id} value={room.id}>
                    {room.nomor} · {room.tipe} · Rp {Number(room.harga).toLocaleString("id-ID")}
                  </option>
                ))}
              </select>
              <label htmlFor="checkin">Tanggal check-in</label>
              <input id="checkin" name="checkin" type="date" min={databaseDate.today} required />
              <label htmlFor="checkout">Tanggal check-out</label>
              <input id="checkout" name="checkout" type="date" min={databaseDate.today} required />
              <button type="submit">Simpan pemesanan</button>
            </form>
          </section>

          <section className="tableWrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Kamar</th>
                  <th>Tamu</th>
                  <th>Tanggal</th>
                  <th>Total</th>
                  <th>Status</th>
                  <th>Aksi</th>
                </tr>
              </thead>
              <tbody>
                {bookings.map((booking) => (
                  <tr key={booking.id}>
                    <td>
                      <div className="roomCell">
                        <div className="roomThumb">
                          <RoomImage src={booking.gambar} alt={`Kamar ${booking.nomor}`} />
                        </div>
                        <div>
                          <strong>{booking.nomor}</strong>
                          <div className="roomType">{booking.tipe}</div>
                        </div>
                      </div>
                    </td>
                    <td>{booking.tamu}</td>
                    <td>
                      {String(booking.checkin).slice(0, 10)}<br />
                      <span className="mutedText">— {String(booking.checkout).slice(0, 10)}</span>
                    </td>
                    <td>Rp {Number(booking.total).toLocaleString("id-ID")}</td>
                    <td><span className="status">{booking.status}</span></td>
                    <td>
                      <div className="actions">
                        {booking.status === "dipesan" && (
                          <form action={updateBookingStatus}>
                            <input type="hidden" name="booking_id" value={booking.id} />
                            <input type="hidden" name="action" value="checkin" />
                            <button type="submit">Check-in</button>
                          </form>
                        )}
                        {booking.status === "checkin" && (
                          <form action={updateBookingStatus}>
                            <input type="hidden" name="booking_id" value={booking.id} />
                            <input type="hidden" name="action" value="checkout" />
                            <button type="submit">Check-out</button>
                          </form>
                        )}
                        {["dipesan", "checkin"].includes(booking.status) && (
                          <form action={updateBookingStatus}>
                            <input type="hidden" name="booking_id" value={booking.id} />
                            <input type="hidden" name="action" value="cancel" />
                            <button className="danger" type="submit">Batalkan</button>
                          </form>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {bookings.length === 0 && <p className="emptyTable">Belum ada pemesanan.</p>}
          </section>
        </div>
        <RoomList rooms={rooms} />
      </main>
    </div>
  );
}
