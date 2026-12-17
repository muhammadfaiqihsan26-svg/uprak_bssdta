import Link from "next/link";
import pool from "../lib/db";
import { getSession } from "../lib/auth";
import { login } from "./actions";
import RoomImage from "./components/RoomImage";

export default async function Home({ searchParams }) {
  const params = await searchParams;
  const [rooms] = await pool.execute(
    "SELECT id, nomor, tipe, harga, gambar FROM rooms ORDER BY nomor",
  );
  const session = await getSession();

  return (
    <main className="homePage">
      <header className="siteHeader">
        <Link className="siteBrand" href="/">Hotel Nusantara</Link>
        <nav className="siteNav">
          <a href="#kamar">Kamar</a>
          {session ? (
            <Link className="siteNavButton" href={`/${session.role}`}>
              Dashboard {session.role}
            </Link>
          ) : (
            <a className="siteNavButton" href="#login">Masuk</a>
          )}
        </nav>
      </header>

      <section className="hero">
        <div className="heroCopy">
          <p className="eyebrow">Penginapan nyaman di jantung kota</p>
          <h1>Hotel Nusantara</h1>
          <p className="heroText">
            Nikmati kenyamanan, pelayanan hangat, dan istirahat yang menenangkan
            untuk perjalanan bisnis maupun liburan.
          </p>
          <a className="heroButton" href="#kamar">Lihat kamar</a>
        </div>

        {!session && (
          <div className="loginCard" id="login">
            <p className="loginLabel">Portal staf</p>
            <h2>Masuk</h2>
            {params?.error && <p className="error">{params.error}</p>}
            <form action={login} className="loginForm">
              <label htmlFor="username">Nama pengguna</label>
              <input id="username" name="username" autoComplete="username" required />
              <label htmlFor="password">Kata sandi</label>
              <input id="password" name="password" type="password" autoComplete="current-password" required />
              <button type="submit">Masuk</button>
            </form>
          </div>
        )}
      </section>

      <section className="roomsSection" id="kamar">
        <div className="sectionHeading">
          <div>
            <p className="eyebrow">Pilihan terbaik</p>
            <h2>Kamar tersedia</h2>
          </div>
          <span>{rooms.length} kamar</span>
        </div>
        {rooms.length === 0 ? (
          <div className="empty">Belum ada kamar yang terdaftar.</div>
        ) : (
          <div className="roomGrid">
            {rooms.map((room) => (
              <article className="roomCard" key={room.id}>
                <div className="roomImage">
                  <RoomImage src={room.gambar} alt={`Kamar ${room.nomor} tipe ${room.tipe}`} />
                </div>
                <div className="roomBody">
                  <div className="roomTitle">
                    <h3>{room.tipe}</h3>
                    <span>Kamar {room.nomor}</span>
                  </div>
                  <p className="price">
                    Rp {Number(room.harga).toLocaleString("id-ID")}
                    <span> / malam</span>
                  </p>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}
