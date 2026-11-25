-- Migrasi untuk database yang diimpor sebelum perubahan terbaru. Jalankan sekali di phpMyAdmin (tab SQL).
--  * durasi minimal sewa 3 jam
--  * fitur Deposit & Refund dihapus (tabel deposit dan kolom deposit)
--  * tambahan mobil (Calya, Sigra, Xenia) dan motor (Vespa Sprint, Aerox 155, Scoopy, Beat)
--  * setiap model diberi 3 unit
-- Cara paling mudah: impor ulang database/rentify.sql (menghapus dan membuat ulang database).
USE rentify;
SET NAMES utf8mb4;

DROP TABLE IF EXISTS deposit;
ALTER TABLE kendaraan DROP COLUMN nilai_deposit;
ALTER TABLE reservasi DROP COLUMN total_deposit;
ALTER TABLE kendaraan ALTER COLUMN durasi_min SET DEFAULT 3;
UPDATE kendaraan SET durasi_min = 3 WHERE durasi_min > 3;
UPDATE `user` SET rekening_deposit = NULL;

INSERT IGNORE INTO kendaraan (id_kategori, merek, model, tahun, plat_nomor, transmisi, bahan_bakar, kapasitas_penumpang, foto_kendaraan, deskripsi, pajak_tahunan, masaBerlaku_stnk, hargaSewa_perJam, durasi_min, durasi_max, status_kendaraan, id_admin) VALUES
(1, 'Toyota',   'Calya G Manual',       2023, 'B 1518 CLY', 'manual',    'bensin', 7, 'uploads/kendaraan/mobil/toyota-calya-g-manual.jpg', 'MPV 7 kursi irit dan lincah, cocok untuk keluarga dan perjalanan dalam kota.', DATE_ADD(CURDATE(), INTERVAL 9 MONTH), DATE_ADD(CURDATE(), INTERVAL 33 MONTH), 45000, 3, 720, 'tersedia', 1),
(1, 'Daihatsu', 'Sigra X MT',           2023, 'B 1619 SGR', 'manual',    'bensin', 7, 'uploads/kendaraan/mobil/daihatsu-sigra-x-mt.jpg', 'MPV 7 kursi ekonomis dengan bagasi lega dan konsumsi bahan bakar hemat.', DATE_ADD(CURDATE(), INTERVAL 8 MONTH), DATE_ADD(CURDATE(), INTERVAL 32 MONTH), 45000, 3, 720, 'tersedia', 1),
(1, 'Daihatsu', 'Xenia 1.5',            2023, 'B 1720 XNA', 'manual',    'bensin', 7, 'uploads/kendaraan/mobil/daihatsu-xenia-1-5.jpg', 'MPV keluarga bermesin 1.5 L dengan kabin luas dan AC double blower.', DATE_ADD(CURDATE(), INTERVAL 10 MONTH), DATE_ADD(CURDATE(), INTERVAL 34 MONTH), 55000, 3, 720, 'tersedia', 1),
(4, 'Piaggio',  'Vespa Sprint',         2023, 'B 4018 VSP', 'automatic', 'bensin', 2, 'uploads/kendaraan/motor/piaggio-vespa-sprint.jpg', 'Skuter matic klasik bergaya Italia, elegan untuk harian maupun jalan santai. Termasuk 2 helm SNI dan jas hujan.', DATE_ADD(CURDATE(), INTERVAL 7 MONTH), DATE_ADD(CURDATE(), INTERVAL 31 MONTH), 40000, 3, 336, 'tersedia', 1),
(4, 'Yamaha',   'Aerox Connected 155',  2024, 'B 4119 AXR', 'automatic', 'bensin', 2, 'uploads/kendaraan/motor/yamaha-aerox-connected-155.jpg', 'Skuter matic sporty bertenaga 155 cc dengan konektivitas Y-Connect. Termasuk 2 helm SNI dan jas hujan.', DATE_ADD(CURDATE(), INTERVAL 10 MONTH), DATE_ADD(CURDATE(), INTERVAL 42 MONTH), 30000, 3, 336, 'tersedia', 1),
(4, 'Honda',    'Scoopy',               2024, 'B 4220 SCP', 'automatic', 'bensin', 2, 'uploads/kendaraan/motor/honda-scoopy.jpg', 'Skuter matic bergaya retro yang ringan dan lincah di dalam kota. Termasuk 2 helm SNI dan jas hujan.', DATE_ADD(CURDATE(), INTERVAL 11 MONTH), DATE_ADD(CURDATE(), INTERVAL 43 MONTH), 22000, 3, 336, 'tersedia', 1),
(4, 'Honda',    'Beat',                 2024, 'B 4321 BET', 'automatic', 'bensin', 2, 'uploads/kendaraan/motor/honda-beat.jpg', 'Skuter matic irit dan ringan, pilihan ekonomis untuk mobilitas harian. Termasuk 2 helm SNI dan jas hujan.', DATE_ADD(CURDATE(), INTERVAL 12 MONTH), DATE_ADD(CURDATE(), INTERVAL 44 MONTH), 20000, 3, 336, 'tersedia', 1);

-- Dua unit tambahan untuk setiap model (plat dibuat otomatis; dilewati bila sudah ada)
INSERT IGNORE INTO kendaraan (id_kategori, merek, model, tahun, plat_nomor, transmisi, bahan_bakar, kapasitas_penumpang, foto_kendaraan, deskripsi, pajak_tahunan, masaBerlaku_stnk, hargaSewa_perJam, durasi_min, durasi_max, status_kendaraan, id_admin)
SELECT v.id_kategori, v.merek, v.model, v.tahun, CONCAT('B ', 3000 + v.id_kendaraan * 10 + n.k, ' ', n.s), v.transmisi, v.bahan_bakar, v.kapasitas_penumpang, v.foto_kendaraan, v.deskripsi,
       v.pajak_tahunan, v.masaBerlaku_stnk, v.hargaSewa_perJam, v.durasi_min, v.durasi_max, 'tersedia', v.id_admin
FROM (SELECT * FROM kendaraan WHERE plat_nomor NOT LIKE '% RT_') v
CROSS JOIN (SELECT 1 AS k, 'RTA' AS s UNION ALL SELECT 2, 'RTB') n
ORDER BY v.id_kendaraan, n.k;

UPDATE kendaraan SET gps_device_id = CONCAT('RTF-GPS-', LPAD(id_kendaraan, 3, '0')) WHERE gps_device_id IS NULL;
