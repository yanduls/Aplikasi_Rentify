-- =====================================================================
-- Rentify — Migrasi fitur Lokasi Armada (GPS tracker, lokasi terakhir)
-- Jalankan SEKALI pada database lama yang sudah diimpor sebelum fitur ini ada.
-- (Impor baru dari rentify.sql sudah memuat kolom-kolom ini.)
-- =====================================================================
USE rentify;

ALTER TABLE kendaraan
    ADD COLUMN gps_device_id     VARCHAR(40)   NULL COMMENT 'ID/IMEI GPS tracker yang terpasang' AFTER id_admin,
    ADD COLUMN lokasi_lat        DECIMAL(10,7) NULL COMMENT 'Lokasi terakhir dari GPS tracker' AFTER gps_device_id,
    ADD COLUMN lokasi_lng        DECIMAL(10,7) NULL AFTER lokasi_lat,
    ADD COLUMN lokasi_diperbarui DATETIME      NULL COMMENT 'Waktu lokasi terakhir diterima' AFTER lokasi_lng,
    ADD UNIQUE KEY uq_kendaraan_gps (gps_device_id);

-- Data contoh (opsional): ID tracker untuk semua unit + lokasi dua unit pertama
UPDATE kendaraan SET gps_device_id = CONCAT('RTF-GPS-', LPAD(id_kendaraan, 3, '0'));
UPDATE kendaraan SET lokasi_lat = -6.2297465, lokasi_lng = 106.8295210, lokasi_diperbarui = NOW() - INTERVAL 25 MINUTE WHERE id_kendaraan = 1;
UPDATE kendaraan SET lokasi_lat = -6.5971469, lokasi_lng = 106.8060388, lokasi_diperbarui = NOW() - INTERVAL 3 HOUR   WHERE id_kendaraan = 2;
