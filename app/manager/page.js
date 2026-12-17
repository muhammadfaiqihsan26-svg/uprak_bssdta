import { redirect } from "next/navigation";
import { requireRole } from "../../lib/auth";
import { backendRequest } from "../../lib/backend-api";
import DashboardNav from "../components/DashboardNav";
import RoomList from "../components/RoomList";

export default async function ManagerPage() {
  let session;
  try {
    session = await requireRole(["manager"]);
  } catch {
    redirect("/");
  }

  const { summary, roomReport, bookings, rooms } = await backendRequest(
    "/api/manager/dashboard",
  );

  return (
    <div className="dashboardPage">
      <DashboardNav
        session={session}
        links={[
          { href: "/", label: "Beranda" },
          { href: "/manager", label: "Laporan" },
        ]}
      />
      <main className="dashboardMain">
        <div className="heading">
          <div>
            <h1>Ringkasan & Laporan</h1>
            <p>Laporan pendapatan dan aktivitas pemesanan.</p>
          </div>
        </div>

        <div className="stats">
          <div className="stat">
            <span>Pendapatan selesai</span>
            <strong>Rp {Number(summary.pendapatan).toLocaleString("id-ID")}</strong>
          </div>
          <div className="stat">
            <span>Total pemesanan</span>
            <strong>{summary.total_pemesanan}</strong>
          </div>
          <div className="stat">
            <span>Pemesanan selesai</span>
            <strong>{summary.selesai}</strong>
          </div>
        </div>

        <RoomList rooms={rooms} />

        <section className="tableWrap">
          <table className="table">
            <thead><tr><th>Nomor</th><th>Tipe</th><th>Pemesanan</th><th>Pendapatan</th></tr></thead>
            <tbody>
              {roomReport.map((room) => (
                <tr key={room.nomor}>
                  <td>{room.nomor}</td>
                  <td>{room.tipe}</td>
                  <td>{room.pemesanan}</td>
                  <td>Rp {Number(room.pendapatan).toLocaleString("id-ID")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        <section className="tableWrap stackGap">
          <table className="table">
            <thead>
              <tr><th>ID</th><th>Tamu</th><th>Kamar</th><th>Tanggal</th><th>Total</th><th>Status</th></tr>
            </thead>
            <tbody>
              {bookings.map((booking) => (
                <tr key={booking.id}>
                  <td>{booking.id}</td>
                  <td>{booking.tamu}</td>
                  <td>{booking.nomor} · {booking.tipe}</td>
                  <td>{String(booking.checkin).slice(0, 10)} — {String(booking.checkout).slice(0, 10)}</td>
                  <td>Rp {Number(booking.total).toLocaleString("id-ID")}</td>
                  <td><span className="status">{booking.status}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
          {bookings.length === 0 && <p className="emptyTable">Belum ada data pemesanan.</p>}
        </section>
      </main>
    </div>
  );
}
