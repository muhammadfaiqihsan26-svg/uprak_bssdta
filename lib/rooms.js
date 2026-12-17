import pool from "./db";

export async function getRoomsWithTodayStatus() {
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
