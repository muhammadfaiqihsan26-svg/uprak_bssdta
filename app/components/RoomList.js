import { updateRoomImage } from "../actions";
import RoomImage from "./RoomImage";

export default function RoomList({ rooms, canChangePhoto = false }) {
  return (
    <section className="roomListSection">
      <div className="roomListHeading">
        <div>
          <p className="eyebrow">Inventaris</p>
          <h2>Daftar kamar</h2>
        </div>
        <span>{rooms.length} kamar</span>
      </div>

      {rooms.length === 0 ? (
        <p className="empty">Belum ada kamar di database.</p>
      ) : (
        <div className="roomGrid">
          {rooms.map((room) => {
            const occupied = Number(room.occupied_today) === 1;
            return (
              <article className="roomCard" key={room.id}>
                <div className="roomImage">
                  <RoomImage
                    src={room.gambar}
                    alt={`Kamar ${room.nomor} tipe ${room.tipe}`}
                  />
                </div>
                <div className="roomBody">
                  <div className="roomTitle">
                    <h3>Kamar {room.nomor}</h3>
                    <span className={`status ${occupied ? "statusOccupied" : "statusAvailable"}`}>
                      {occupied ? "Terisi hari ini" : "Tersedia"}
                    </span>
                  </div>
                  <p>{room.tipe}</p>
                  <p className="price">
                    Rp {Number(room.harga).toLocaleString("id-ID")}
                    <span> / malam</span>
                  </p>

                  {canChangePhoto && (
                    <form action={updateRoomImage} className="roomPhotoForm">
                      <input type="hidden" name="room_id" value={room.id} />
                      <label htmlFor={`photo-${room.id}`}>Ganti foto</label>
                      <input
                        id={`photo-${room.id}`}
                        name="gambar"
                        type="file"
                        accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                        required
                      />
                      <button type="submit">Simpan foto</button>
                    </form>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
