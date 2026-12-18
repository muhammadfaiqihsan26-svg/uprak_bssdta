CREATE TABLE IF NOT EXISTS users (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  username VARCHAR(100) NOT NULL UNIQUE,
  password CHAR(32) NOT NULL,
  role ENUM('admin','resepsionis','manager') NOT NULL
);
CREATE TABLE IF NOT EXISTS rooms (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  nomor VARCHAR(20) NOT NULL UNIQUE,
  tipe VARCHAR(100) NOT NULL,
  harga INT UNSIGNED NOT NULL,
  gambar VARCHAR(255) NULL
);
CREATE TABLE IF NOT EXISTS bookings (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  tamu VARCHAR(150) NOT NULL,
  room_id INT UNSIGNED NOT NULL,
  checkin DATE NOT NULL,
  checkout DATE NOT NULL,
  total BIGINT UNSIGNED NOT NULL,
  status ENUM('dipesan','checkin','checkout','dibatalkan') NOT NULL DEFAULT 'dipesan',
  KEY idx_room_dates (room_id, checkin, checkout),
  CONSTRAINT fk_booking_room FOREIGN KEY (room_id) REFERENCES rooms(id)
);
