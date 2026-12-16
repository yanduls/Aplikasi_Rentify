-- =====================================================================
-- Rentify — Skema database (MySQL 5.7+/MariaDB 10.4+, XAMPP)
-- Mengikuti ERD: Admin, User, Kategori, Kendaraan, Reservasi,
-- Transaksi, Pembayaran. Nama tabel & kolom sama persis ERD.
-- =====================================================================

SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 0;

DROP DATABASE IF EXISTS rentify;
CREATE DATABASE rentify CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE rentify;

-- ---------------------------------------------------------------------
-- Admin : pengelola armada
-- ---------------------------------------------------------------------
CREATE TABLE admin (
    id_admin    INT UNSIGNED NOT NULL AUTO_INCREMENT,
    nama        VARCHAR(100) NOT NULL,
    email       VARCHAR(150) NOT NULL,
    password    VARCHAR(255) NOT NULL,
    no_telepon  VARCHAR(20)  NULL,
    PRIMARY KEY (id_admin),
    UNIQUE KEY uq_admin_email (email)
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------
-- User : penyewa kendaraan
-- (kolom `alamat` berasal dari class diagram User)
-- ---------------------------------------------------------------------
CREATE TABLE `user` (
    id_user           INT UNSIGNED NOT NULL AUTO_INCREMENT,
    nama_lengkap      VARCHAR(120) NOT NULL,
    email             VARCHAR(150) NOT NULL,
    password          VARCHAR(255) NOT NULL,
    no_telepon        VARCHAR(20)  NOT NULL,
    alamat            TEXT         NULL,
    nik               CHAR(16)     NOT NULL,
    jenis_sim         ENUM('A','C','A_C') NOT NULL COMMENT 'A = mobil, C = motor, A_C = keduanya',
    foto_ktp          VARCHAR(255) NULL,
    foto_sim          VARCHAR(255) NULL,
    no_sim            VARCHAR(30)  NULL COMMENT 'Nomor lama tanpa golongan yang pasti',
    no_sim_a          VARCHAR(30)  NULL,
    no_sim_c          VARCHAR(30)  NULL,
    rekening_deposit  VARCHAR(150) NULL COMMENT 'Format: BANK - NOMOR - NAMA PEMILIK',
    masa_berlaku_sim  DATE         NOT NULL,
    status_akun       ENUM('menunggu_verifikasi','aktif','ditolak','nonaktif') NOT NULL DEFAULT 'menunggu_verifikasi',
    PRIMARY KEY (id_user),
    UNIQUE KEY uq_user_email (email),
    UNIQUE KEY uq_user_nik (nik)
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------
-- Kategori : dikelola Admin, mengelompokkan Kendaraan
-- ---------------------------------------------------------------------
CREATE TABLE kategori (
    id_kategori      INT UNSIGNED NOT NULL AUTO_INCREMENT,
    nama_kategori    VARCHAR(80)  NOT NULL,
    jenis_kendaraan  ENUM('mobil','motor') NOT NULL,
    id_admin         INT UNSIGNED NULL,
    PRIMARY KEY (id_kategori),
    UNIQUE KEY uq_kategori_nama (nama_kategori),
    CONSTRAINT fk_kategori_admin FOREIGN KEY (id_admin) REFERENCES admin (id_admin) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------
-- Kendaraan : dikelola Admin, dikelompokkan Kategori
-- durasi_min / durasi_max dalam satuan JAM
-- ---------------------------------------------------------------------
CREATE TABLE kendaraan (
    id_kendaraan         INT UNSIGNED NOT NULL AUTO_INCREMENT,
    id_kategori          INT UNSIGNED NOT NULL,
    merek                VARCHAR(60)  NOT NULL,
    model                VARCHAR(80)  NOT NULL,
    tahun                SMALLINT UNSIGNED NOT NULL,
    plat_nomor           VARCHAR(15)  NOT NULL,
    transmisi            ENUM('automatic','manual') NOT NULL,
    bahan_bakar          ENUM('bensin','diesel','listrik','hybrid') NOT NULL,
    kapasitas_penumpang  TINYINT UNSIGNED NOT NULL,
    foto_kendaraan       VARCHAR(255) NULL,
    deskripsi            TEXT NULL,
    pajak_tahunan        DATE NOT NULL COMMENT 'Jatuh tempo pajak tahunan',
    masaBerlaku_stnk     DATE NOT NULL,
    hargaSewa_perJam     DECIMAL(12,2) NOT NULL,
    durasi_min           SMALLINT UNSIGNED NOT NULL DEFAULT 3,
    durasi_max           SMALLINT UNSIGNED NOT NULL DEFAULT 720,
    status_kendaraan     ENUM('tersedia','disewa','perawatan','nonaktif') NOT NULL DEFAULT 'tersedia',
    id_admin             INT UNSIGNED NULL,
    gps_device_id        VARCHAR(40)   NULL COMMENT 'ID/IMEI GPS tracker yang terpasang',
    lokasi_lat           DECIMAL(10,7) NULL COMMENT 'Lokasi terakhir dari GPS tracker',
    lokasi_lng           DECIMAL(10,7) NULL,
    lokasi_diperbarui    DATETIME      NULL COMMENT 'Waktu lokasi terakhir diterima',
    PRIMARY KEY (id_kendaraan),
    UNIQUE KEY uq_kendaraan_plat (plat_nomor),
    UNIQUE KEY uq_kendaraan_gps (gps_device_id),
    KEY idx_kendaraan_kategori (id_kategori),
    CONSTRAINT fk_kendaraan_kategori FOREIGN KEY (id_kategori) REFERENCES kategori (id_kategori) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_kendaraan_admin FOREIGN KEY (id_admin) REFERENCES admin (id_admin) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------
-- Reservasi : dibuat User, memesan Kendaraan
-- ---------------------------------------------------------------------
CREATE TABLE reservasi (
    id_reservasi      INT UNSIGNED NOT NULL AUTO_INCREMENT,
    kode_reservasi    VARCHAR(20)  NOT NULL,
    id_user           INT UNSIGNED NOT NULL,
    id_kendaraan      INT UNSIGNED NOT NULL,
    tanggal_mulai     DATETIME     NOT NULL,
    tanggal_selesai   DATETIME     NOT NULL,
    batas_pembayaran  DATETIME     NOT NULL,
    durasi_hari       SMALLINT UNSIGNED NOT NULL,
    status_reservasi  ENUM('menunggu_pembayaran','menunggu_verifikasi','dikonfirmasi','berjalan','selesai','dibatalkan','kedaluwarsa') NOT NULL DEFAULT 'menunggu_pembayaran',
    biaya_sewa        DECIMAL(12,2) NOT NULL,
    PRIMARY KEY (id_reservasi),
    UNIQUE KEY uq_reservasi_kode (kode_reservasi),
    KEY idx_reservasi_user (id_user),
    KEY idx_reservasi_jadwal (id_kendaraan, tanggal_mulai, tanggal_selesai),
    KEY idx_reservasi_status (status_reservasi),
    CONSTRAINT fk_reservasi_user FOREIGN KEY (id_user) REFERENCES `user` (id_user) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_reservasi_kendaraan FOREIGN KEY (id_kendaraan) REFERENCES kendaraan (id_kendaraan) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------
-- Transaksi : serah terima (0..1 per Reservasi), diproses Admin
-- ---------------------------------------------------------------------
CREATE TABLE transaksi (
    id_transaksi          INT UNSIGNED NOT NULL AUTO_INCREMENT,
    id_reservasi          INT UNSIGNED NOT NULL,
    tgl_pengambilan       DATETIME NOT NULL,
    tgl_pengembalian      DATETIME NULL,
    odometer_awal         INT UNSIGNED NOT NULL,
    odometer_akhir        INT UNSIGNED NULL,
    bbm_awal              TINYINT UNSIGNED NOT NULL COMMENT 'Persen 0-100',
    bbm_akhir             TINYINT UNSIGNED NULL COMMENT 'Persen 0-100',
    kondisi_pengembalian  ENUM('baik','rusak_ringan','rusak_berat') NULL,
    denda_keterlambatan   DECIMAL(12,2) NOT NULL DEFAULT 0,
    denda_kerusakan       DECIMAL(12,2) NOT NULL DEFAULT 0,
    denda_bbm             DECIMAL(12,2) NOT NULL DEFAULT 0,
    total_bayar           DECIMAL(12,2) NOT NULL DEFAULT 0 COMMENT 'Biaya sewa + seluruh denda',
    id_admin              INT UNSIGNED NULL,
    PRIMARY KEY (id_transaksi),
    UNIQUE KEY uq_transaksi_reservasi (id_reservasi),
    CONSTRAINT fk_transaksi_reservasi FOREIGN KEY (id_reservasi) REFERENCES reservasi (id_reservasi) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT fk_transaksi_admin FOREIGN KEY (id_admin) REFERENCES admin (id_admin) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------
-- ---------------------------------------------------------------------

-- ---------------------------------------------------------------------
-- Pembayaran : 1..* per Reservasi, diverifikasi Admin
-- jenis 'sewa_deposit' = pembayaran sewa (nama enum dipertahankan); 'denda' = tagihan denda
-- ---------------------------------------------------------------------
CREATE TABLE pembayaran (
    id_pembayaran      INT UNSIGNED NOT NULL AUTO_INCREMENT,
    id_reservasi       INT UNSIGNED NOT NULL,
    status_pembayaran  ENUM('menunggu_pembayaran','menunggu_verifikasi','terverifikasi','ditolak','kedaluwarsa','dibatalkan') NOT NULL DEFAULT 'menunggu_pembayaran',
    jumlah_pembayaran  DECIMAL(12,2) NOT NULL,
    tgl_pembayaran     DATETIME NULL,
    metode_pembayaran  ENUM('qris','virtual_account','transfer_manual','gopay') NULL,
    bukti_pembayaran   VARCHAR(255) NULL,
    jenis_pembayaran   ENUM('sewa_deposit','denda') NOT NULL DEFAULT 'sewa_deposit',
    id_admin           INT UNSIGNED NULL,
    PRIMARY KEY (id_pembayaran),
    KEY idx_pembayaran_reservasi (id_reservasi),
    KEY idx_pembayaran_status (status_pembayaran),
    CONSTRAINT fk_pembayaran_reservasi FOREIGN KEY (id_reservasi) REFERENCES reservasi (id_reservasi) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT fk_pembayaran_admin FOREIGN KEY (id_admin) REFERENCES admin (id_admin) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB;

SET FOREIGN_KEY_CHECKS = 1;
-- =====================================================================
-- Rentify — Data demo
-- Tanggal reservasi dihitung relatif terhadap waktu impor (NOW()),
-- sehingga contoh "sedang disewa", "jatuh tempo hari ini", dan hitung
-- mundur pembayaran selalu masuk akal kapan pun file ini diimpor.
--
-- Akun admin   : admin@rentify.id   / Admin#2026
-- Akun penyewa : penyewa@rentify.id / Rentify#2026  (semua penyewa demo memakai sandi ini)
-- =====================================================================

USE rentify;
SET NAMES utf8mb4;
-- samakan dengan zona waktu aplikasi (config: Asia/Jakarta)
SET time_zone = '+07:00';

SET @h  = CAST(DATE_FORMAT(NOW(), '%Y-%m-%d %H:00:00') AS DATETIME);
SET @pw_admin = '$2y$10$RhGMIBIf3ZrMeMVqlUZQneLc3ZGQBqrQmfZEQq0dKzsxYV7gimIw2';
SET @pw_user  = '$2y$10$lD61C1rNHqSPaf3sq0fBQOG2rN2Z0G4elrnSBKuIyzUVZdeuIMzFW';

-- ---------------------------------------------------------------- Admin
INSERT INTO admin (id_admin, nama, email, password, no_telepon) VALUES
(1, 'Yoga Pratama', 'admin@rentify.id', @pw_admin, '081211110004'),
(2, 'Nadia Putri',  'nadia@rentify.id', @pw_admin, '081211110005');

-- ---------------------------------------------------------------- User
INSERT INTO `user` (id_user, nama_lengkap, email, password, no_telepon, alamat, nik, jenis_sim, foto_ktp, foto_sim, no_sim, rekening_deposit, masa_berlaku_sim, status_akun) VALUES
(1, 'Budi Santoso',   'penyewa@rentify.id', @pw_user, '081298765432', 'Jl. Kemang Raya No. 12, RT 04/RW 02, Bangka, Mampang Prapatan, Jakarta Selatan 12730', '3171052908890001', 'A_C', 'uploads/dokumen/ktp-1.png', 'uploads/dokumen/sim-1.png', '0982-1249-1120', 'BCA - 8270192881 - Budi Santoso', '2028-08-24', 'aktif'),
(2, 'Siti Rahmawati', 'siti@rentify.id',    @pw_user, '081377712345', 'Jl. Dago No. 88, Coblong, Bandung 40135', '3273014503920002', 'A',   'uploads/dokumen/ktp-2.png', 'uploads/dokumen/sim-2.png', '9203-5512-0871', 'BNI - 0291837465 - Siti Rahmawati', '2029-03-05', 'aktif'),
(3, 'Dimas Prasetyo', 'dimas@rentify.id',   @pw_user, '085611223344', 'Jl. Cempaka Putih Tengah No. 7, Jakarta Pusat 10510', '3171031107950003', 'A_C', 'uploads/dokumen/ktp-3.png', 'uploads/dokumen/sim-3.png', '9507-1100-4432', 'Mandiri - 1270009876543 - Dimas Prasetyo', '2027-07-11', 'aktif'),
(4, 'Jessica Wong',   'jessica@rentify.id', @pw_user, '087788990011', 'Apartemen Taman Anggrek Tower 3, Jakarta Barat 11470', '3173045612970004', 'A_C', 'uploads/dokumen/ktp-4.png', 'uploads/dokumen/sim-4.png', '9712-5600-1188', 'BCA - 5440123987 - Jessica Wong', '2030-12-16', 'aktif'),
(5, 'Hendra Wijaya',  'hendra@rentify.id',  @pw_user, '081122334455', 'Jl. Pemuda No. 21, Semarang 50132', '3374022009880005', 'A_C', 'uploads/dokumen/ktp-5.png', 'uploads/dokumen/sim-5.png', '8809-2000-7765', 'BRI - 002101009876501 - Hendra Wijaya', '2028-09-20', 'aktif'),
(6, 'Rina Kartika',   'rina@rentify.id',    @pw_user, '082233445566', 'Jl. Malioboro No. 5, Yogyakarta 55271', '3471056704990006', 'C',   'uploads/dokumen/ktp-6.png', 'uploads/dokumen/sim-6.png', '9904-6700-2231', 'BSI - 7123456789 - Rina Kartika', '2029-04-27', 'menunggu_verifikasi'),
(7, 'Agus Salim',     'agus@rentify.id',    @pw_user, '081399887766', 'Jl. Diponegoro No. 40, Surabaya 60241', '3578011503850007', 'A',   'uploads/dokumen/ktp-7.png', 'uploads/dokumen/sim-7.png', '8503-1500-9090', 'Mandiri - 1420001112223 - Agus Salim', '2025-03-15', 'ditolak');

UPDATE `user` SET no_sim_a = no_sim, no_sim = NULL WHERE jenis_sim = 'A' AND no_sim IS NOT NULL;
UPDATE `user` SET no_sim_c = no_sim, no_sim = NULL WHERE jenis_sim = 'C' AND no_sim IS NOT NULL;

-- ---------------------------------------------------------------- Kategori
INSERT INTO kategori (id_kategori, nama_kategori, jenis_kendaraan, id_admin) VALUES
(1, 'MPV Family',          'mobil', 1),
(2, 'SUV Tangguh',         'mobil', 1),
(3, 'Sedan & City Car',    'mobil', 1),
(4, 'Motor Matic Harian',  'motor', 1),
(5, 'Motor Sport & Touring','motor', 1);

-- ---------------------------------------------------------------- Kendaraan
INSERT INTO kendaraan (id_kendaraan, id_kategori, merek, model, tahun, plat_nomor, transmisi, bahan_bakar, kapasitas_penumpang, foto_kendaraan, deskripsi, pajak_tahunan, masaBerlaku_stnk, hargaSewa_perJam, durasi_min, durasi_max, status_kendaraan, id_admin) VALUES
(1,  1, 'Toyota',     'Innova Zenix 2.0 V',     2023, 'B 1245 SOH', 'automatic', 'bensin',  7, 'uploads/kendaraan/mobil/toyota-innova-zenix-2-0-v.jpg', 'MPV keluarga 7 kursi dengan kabin lega, 4 koper, captain seat baris kedua, dan GPS siaga.', DATE_ADD(CURDATE(), INTERVAL 13 MONTH), DATE_ADD(CURDATE(), INTERVAL 37 MONTH),  85000, 3, 720, 'disewa',    1),
(2,  2, 'Honda',      'HR-V RS Turbo',          2022, 'B 8821 KLO', 'automatic', 'bensin',  5, 'uploads/kendaraan/mobil/honda-hr-v-rs-turbo.jpg', 'Compact SUV bertenaga turbo dengan Honda Sensing, cocok untuk perjalanan luar kota.', DATE_ADD(CURDATE(), INTERVAL 10 MONTH), DATE_ADD(CURDATE(), INTERVAL 34 MONTH),  75000, 3, 720, 'disewa',    1),
(3,  2, 'Hyundai',    'Ioniq 5 Signature',      2023, 'B 1902 EVX', 'automatic', 'listrik', 5, 'uploads/kendaraan/mobil/hyundai-ioniq-5-signature.jpg', 'SUV listrik jarak tempuh 450 km, termasuk kartu pengisian SPKLU.', DATE_ADD(CURDATE(), INTERVAL 8 MONTH),  DATE_ADD(CURDATE(), INTERVAL 44 MONTH), 110000, 3, 720, 'tersedia',  1),
(4,  4, 'Honda',      'PCX 160 ABS',            2023, 'B 3451 TGB', 'automatic', 'bensin',  2, 'uploads/kendaraan/motor/honda-pcx-160-abs.jpg', 'Skuter matic nyaman untuk harian. Termasuk 2 helm SNI dan jas hujan.', DATE_ADD(CURDATE(), INTERVAL 6 MONTH),  DATE_ADD(CURDATE(), INTERVAL 30 MONTH),  25000, 3, 336, 'tersedia',  1),
(5,  5, 'Yamaha',     'XMAX 250 Connected',     2023, 'B 6701 PWQ', 'automatic', 'bensin',  2, 'uploads/kendaraan/motor/yamaha-xmax-250-connected.jpg', 'Maxi scooter touring dengan phone mount dan port GPS.', DATE_ADD(CURDATE(), INTERVAL 9 MONTH),  DATE_ADD(CURDATE(), INTERVAL 33 MONTH),  35000, 3, 336, 'tersedia',  1),
(6,  1, 'Mitsubishi', 'Xpander Ultimate',       2022, 'B 4429 UIO', 'automatic', 'bensin',  7, 'uploads/kendaraan/mobil/mitsubishi-xpander-ultimate.jpg', 'MPV crossover dengan asuransi all-risk aktif.', DATE_ADD(CURDATE(), INTERVAL 4 MONTH),  DATE_ADD(CURDATE(), INTERVAL 28 MONTH),  60000, 3, 720, 'tersedia',  1),
(7,  1, 'Toyota',     'Avanza 1.5 G',           2023, 'B 2419 PQR', 'automatic', 'bensin',  7, 'uploads/kendaraan/mobil/toyota-avanza-1-5-g.jpg', 'MPV hemat bahan bakar dengan double blower AC.', DATE_ADD(CURDATE(), INTERVAL 7 MONTH),  DATE_ADD(CURDATE(), INTERVAL 31 MONTH),  47000, 3, 720, 'tersedia',  1),
(8,  1, 'Hyundai',    'Stargazer X',            2023, 'B 9081 GHI', 'automatic', 'bensin',  7, 'uploads/kendaraan/mobil/hyundai-stargazer-x.jpg', 'MPV modern dengan fitur keselamatan SmartSense.', DATE_ADD(CURDATE(), INTERVAL 11 MONTH), DATE_ADD(CURDATE(), INTERVAL 35 MONTH),  55000, 3, 720, 'tersedia',  2),
(9,  4, 'Yamaha',     'NMAX Connected 165',     2024, 'B 5512 NMX', 'automatic', 'bensin',  2, 'uploads/kendaraan/motor/yamaha-nmax-connected-165.jpg', 'Skuter premium keyless smart key, bagasi luas.', DATE_ADD(CURDATE(), INTERVAL 12 MONTH), DATE_ADD(CURDATE(), INTERVAL 48 MONTH),  25000, 3, 336, 'tersedia',  2),
(10, 3, 'Honda',      'Brio RS',                2023, 'B 7720 BRS', 'manual',   'bensin',  5, 'uploads/kendaraan/mobil/honda-brio-rs.jpg', 'City car lincah dan irit untuk dalam kota.', DATE_ADD(CURDATE(), INTERVAL 20 DAY),  DATE_ADD(CURDATE(), INTERVAL 26 MONTH),  35000, 3, 720, 'tersedia',  2),
(11, 3, 'Honda',      'City Hatchback RS',      2023, 'B 3310 CTY', 'automatic', 'bensin',  5, 'uploads/kendaraan/mobil/honda-city-hatchback-rs.jpg', 'Hatchback sporty dengan kabin senyap dan bagasi fleksibel.', DATE_ADD(CURDATE(), INTERVAL 5 MONTH),  DATE_ADD(CURDATE(), INTERVAL 29 MONTH),  45000, 3, 720, 'tersedia',  2),
(12, 5, 'Kawasaki',   'Ninja 250 FI',           2022, 'B 4250 KWS', 'manual',   'bensin',  2, 'uploads/kendaraan/motor/kawasaki-ninja-250-fi.jpg', 'Motor sport 250 cc untuk touring akhir pekan.', DATE_ADD(CURDATE(), INTERVAL 3 MONTH),  DATE_ADD(CURDATE(), INTERVAL 27 MONTH),  40000, 3, 336, 'tersedia',  1),
(13, 4, 'Honda',      'Vario 160',              2024, 'B 3160 VRO', 'automatic', 'bensin',  2, 'uploads/kendaraan/motor/honda-vario-160.jpg', 'Skuter matic harian yang ringan dan irit.', DATE_ADD(CURDATE(), INTERVAL 14 MONTH), DATE_ADD(CURDATE(), INTERVAL 50 MONTH),  15000, 3, 336, 'perawatan', 1),
(14, 2, 'Toyota',     'Fortuner 2.8 VRZ',       2022, 'B 2770 FRT', 'automatic', 'diesel',  7, 'uploads/kendaraan/mobil/toyota-fortuner-2-8-vrz.jpg', 'SUV diesel 4x2 tangguh untuk perjalanan jauh dan medan berat.', DATE_ADD(CURDATE(), INTERVAL 2 MONTH),  DATE_ADD(CURDATE(), INTERVAL 26 MONTH),  95000, 3, 720, 'tersedia',  1),
(15, 1, 'Toyota',     'Calya G Manual',         2023, 'B 1518 CLY', 'manual',    'bensin',  7, 'uploads/kendaraan/mobil/toyota-calya-g-manual.jpg', 'MPV 7 kursi irit dan lincah, cocok untuk keluarga dan perjalanan dalam kota.', DATE_ADD(CURDATE(), INTERVAL 9 MONTH),  DATE_ADD(CURDATE(), INTERVAL 33 MONTH),  45000, 3, 720, 'tersedia',  1),
(16, 1, 'Daihatsu',   'Sigra X MT',             2023, 'B 1619 SGR', 'manual',    'bensin',  7, 'uploads/kendaraan/mobil/daihatsu-sigra-x-mt.jpg', 'MPV 7 kursi ekonomis dengan bagasi lega dan konsumsi bahan bakar hemat.', DATE_ADD(CURDATE(), INTERVAL 8 MONTH),  DATE_ADD(CURDATE(), INTERVAL 32 MONTH),  45000, 3, 720, 'tersedia',  1),
(17, 1, 'Daihatsu',   'Xenia 1.5',              2023, 'B 1720 XNA', 'manual',    'bensin',  7, 'uploads/kendaraan/mobil/daihatsu-xenia-1-5.jpg', 'MPV keluarga bermesin 1.5 L dengan kabin luas dan AC double blower.', DATE_ADD(CURDATE(), INTERVAL 10 MONTH), DATE_ADD(CURDATE(), INTERVAL 34 MONTH),  55000, 3, 720, 'tersedia',  1),
(18, 4, 'Piaggio',    'Vespa Sprint',                2023, 'B 4018 VSP', 'automatic', 'bensin',  2, 'uploads/kendaraan/motor/piaggio-vespa-sprint.jpg', 'Skuter matic klasik bergaya Italia, elegan untuk harian maupun jalan santai. Termasuk 2 helm SNI dan jas hujan.', DATE_ADD(CURDATE(), INTERVAL 7 MONTH),  DATE_ADD(CURDATE(), INTERVAL 31 MONTH),  31250, 3, 336, 'tersedia',  1),
(19, 4, 'Yamaha',     'Aerox Connected 155',         2024, 'B 4119 AXR', 'automatic', 'bensin',  2, 'uploads/kendaraan/motor/yamaha-aerox-connected-155.jpg', 'Skuter matic sporty bertenaga 155 cc dengan konektivitas Y-Connect. Termasuk 2 helm SNI dan jas hujan.', DATE_ADD(CURDATE(), INTERVAL 10 MONTH), DATE_ADD(CURDATE(), INTERVAL 42 MONTH),  22500, 3, 336, 'tersedia',  1),
(20, 4, 'Honda',      'Scoopy',                      2024, 'B 4220 SCP', 'automatic', 'bensin',  2, 'uploads/kendaraan/motor/honda-scoopy.jpg', 'Skuter matic bergaya retro yang ringan dan lincah di dalam kota. Termasuk 2 helm SNI dan jas hujan.', DATE_ADD(CURDATE(), INTERVAL 11 MONTH), DATE_ADD(CURDATE(), INTERVAL 43 MONTH),  18750, 3, 336, 'tersedia',  1),
(21, 4, 'Honda',      'Beat',                        2024, 'B 4321 BET', 'automatic', 'bensin',  2, 'uploads/kendaraan/motor/honda-beat.jpg', 'Skuter matic irit dan ringan, pilihan ekonomis untuk mobilitas harian. Termasuk 2 helm SNI dan jas hujan.', DATE_ADD(CURDATE(), INTERVAL 12 MONTH), DATE_ADD(CURDATE(), INTERVAL 44 MONTH),  13750, 3, 336, 'tersedia',  1);

-- Tambahan unit: setiap model punya 3 unit (unit asli + 2 unit tambahan dengan plat berbeda)
INSERT INTO kendaraan (id_kategori, merek, model, tahun, plat_nomor, transmisi, bahan_bakar, kapasitas_penumpang, foto_kendaraan, deskripsi, pajak_tahunan, masaBerlaku_stnk, hargaSewa_perJam, durasi_min, durasi_max, status_kendaraan, id_admin)
SELECT v.id_kategori, v.merek, v.model, v.tahun, CONCAT('B ', 3000 + v.id_kendaraan * 10 + n.k, ' ', n.s), v.transmisi, v.bahan_bakar, v.kapasitas_penumpang, v.foto_kendaraan, v.deskripsi,
       v.pajak_tahunan, v.masaBerlaku_stnk, v.hargaSewa_perJam, v.durasi_min, v.durasi_max, 'tersedia', v.id_admin
FROM kendaraan v CROSS JOIN (SELECT 1 AS k, 'RTA' AS s UNION ALL SELECT 2, 'RTB') n
WHERE v.id_kendaraan <= 21
ORDER BY v.id_kendaraan, n.k;

-- GPS tracker terpasang di setiap unit; dua unit yang sedang disewa sudah mengirim lokasi terakhir
UPDATE kendaraan SET gps_device_id = CONCAT('RTF-GPS-', LPAD(id_kendaraan, 3, '0'));
UPDATE kendaraan SET lokasi_lat = -6.2297465, lokasi_lng = 106.8295210, lokasi_diperbarui = NOW() - INTERVAL 25 MINUTE WHERE id_kendaraan = 1;
UPDATE kendaraan SET lokasi_lat = -6.5971469, lokasi_lng = 106.8060388, lokasi_diperbarui = NOW() - INTERVAL 3 HOUR   WHERE id_kendaraan = 2;

-- ---------------------------------------------------------------- Reservasi
-- Biaya sewa = paket 24 jam (8 x tarif per jam) per hari penuh + sisa jam (maks. 1 paket); diskon 10% untuk sewa >= 72 jam.
INSERT INTO reservasi (id_reservasi, kode_reservasi, id_user, id_kendaraan, tanggal_mulai, tanggal_selesai, batas_pembayaran, durasi_hari, status_reservasi, biaya_sewa) VALUES
-- R1 Budi · Innova · sedang berjalan, jatuh tempo kembali jam ini (contoh inspeksi pengembalian)
(1,  CONCAT('RN-', DATE_FORMAT(@h - INTERVAL 4 DAY,  '%Y%m%d'), '-8891'), 1, 1,  @h - INTERVAL 57 HOUR, @h, @h - INTERVAL 81 HOUR, 3, 'berjalan',            2040000),
-- R2 Siti · HR-V · berjalan, kembali 2 jam lagi
(2,  CONCAT('RN-', DATE_FORMAT(@h - INTERVAL 2 DAY,  '%Y%m%d'), '-4012'), 2, 2,  @h - INTERVAL 24 HOUR, @h + INTERVAL 2 HOUR, @h - INTERVAL 47 HOUR, 2, 'berjalan',             750000),
-- R3 Dimas · Xpander · selesai, ada denda kerusakan, tagihan denda menunggu pembayaran
(3,  CONCAT('RN-', DATE_FORMAT(@h - INTERVAL 5 DAY,  '%Y%m%d'), '-1102'), 3, 6,  @h - INTERVAL 72 HOUR, @h - INTERVAL 24 HOUR, @h - INTERVAL 119 HOUR, 2, 'selesai',             960000),
-- R4 Jessica · Stargazer · selesai
(4,  CONCAT('RN-', DATE_FORMAT(@h - INTERVAL 12 DAY, '%Y%m%d'), '-7741'), 4, 8,  @h - INTERVAL 10 DAY,  @h - INTERVAL 7 DAY, @h - INTERVAL 287 HOUR, 3, 'selesai',            1188000),
-- R5 Hendra · Avanza · selesai
(5,  CONCAT('RN-', DATE_FORMAT(@h - INTERVAL 9 DAY,  '%Y%m%d'), '-9923'), 5, 7,  @h - INTERVAL 8 DAY,   @h - INTERVAL 7 DAY, @h - INTERVAL 215 HOUR, 1, 'selesai',             376000),
-- R6 Budi · PCX · menunggu pembayaran (hitung mundur 45 menit)
(6,  CONCAT('RN-', DATE_FORMAT(NOW(), '%Y%m%d'), '-5170'),                 1, 4,  @h + INTERVAL 1 DAY,   @h + INTERVAL 2 DAY, NOW() + INTERVAL 45 MINUTE, 1, 'menunggu_pembayaran', 200000),
-- R7 Jessica · Ioniq 5 · bukti transfer menunggu verifikasi admin
(7,  CONCAT('RN-', DATE_FORMAT(NOW(), '%Y%m%d'), '-3326'),                 4, 3,  @h + INTERVAL 3 DAY,   @h + INTERVAL 5 DAY, NOW() + INTERVAL 40 MINUTE, 2, 'menunggu_verifikasi', 1760000),
-- R8 Budi · Fortuner · terkonfirmasi, diambil 2 jam lagi
(8,  CONCAT('RN-', DATE_FORMAT(@h - INTERVAL 1 DAY,  '%Y%m%d'), '-6650'), 1, 14, @h + INTERVAL 2 HOUR,  @h + INTERVAL 50 HOUR, @h - INTERVAL 23 HOUR, 2, 'dikonfirmasi',        1520000),
-- R9 Hendra · NMAX · kedaluwarsa (tidak dibayar, memakai tarif lama saat dipesan)
(9,  CONCAT('RN-', DATE_FORMAT(@h - INTERVAL 6 DAY,  '%Y%m%d'), '-2208'), 5, 9,  @h - INTERVAL 5 DAY,   @h - INTERVAL 4 DAY, @h - INTERVAL 143 HOUR, 1, 'kedaluwarsa',         128000),
-- R10 Dimas · Brio · dibatalkan penyewa sebelum membayar
(10, CONCAT('RN-', DATE_FORMAT(@h - INTERVAL 3 DAY,  '%Y%m%d'), '-4471'), 3, 10, @h + INTERVAL 4 DAY,   @h + INTERVAL 5 DAY, @h - INTERVAL 71 HOUR, 1, 'dibatalkan',          280000),
-- R11 Budi · City Hatchback · selesai, terlambat 3 jam, denda dilunasi
(11, CONCAT('RN-', DATE_FORMAT(@h - INTERVAL 32 DAY, '%Y%m%d'), '-1987'), 1, 11, @h - INTERVAL 30 DAY,  @h - INTERVAL 29 DAY, @h - INTERVAL 767 HOUR, 1, 'selesai',             360000),
-- R12 Dimas · Ninja 250 · selesai, rusak berat: tagihan denda menunggu pembayaran
(12, CONCAT('RN-', DATE_FORMAT(@h - INTERVAL 16 DAY, '%Y%m%d'), '-7302'), 3, 12, @h - INTERVAL 14 DAY,  @h - INTERVAL 13 DAY, @h - INTERVAL 383 HOUR, 1, 'selesai',             320000);

-- ---------------------------------------------------------------- Pembayaran
INSERT INTO pembayaran (id_reservasi, status_pembayaran, jumlah_pembayaran, tgl_pembayaran, metode_pembayaran, bukti_pembayaran, jenis_pembayaran, id_admin) VALUES
(1, 'terverifikasi',       2040000, @h - INTERVAL 82 HOUR,     'virtual_account', NULL,                              'sewa_deposit', 1),
(2, 'terverifikasi',       750000, @h - INTERVAL 48 HOUR,     'qris', 'uploads/pembayaran/bukti-2.png', 'sewa_deposit', 1),
(3, 'terverifikasi',       960000, @h - INTERVAL 120 HOUR,    'qris',            NULL,                              'sewa_deposit', 2),
(4, 'terverifikasi',       1188000, @h - INTERVAL 288 HOUR,    'virtual_account', NULL,                              'sewa_deposit', 1),
(5, 'terverifikasi',        376000, @h - INTERVAL 216 HOUR,    'virtual_account',           NULL,                              'sewa_deposit', 2),
(6, 'menunggu_pembayaran',  200000, NULL,                      NULL,              NULL,                              'sewa_deposit', NULL),
(7, 'menunggu_verifikasi', 1760000, NOW() - INTERVAL 20 MINUTE,'qris', 'uploads/pembayaran/bukti-7.png', 'sewa_deposit', NULL),
(8, 'terverifikasi',       1520000, @h - INTERVAL 24 HOUR,     'virtual_account', NULL,                              'sewa_deposit', 1),
(9, 'kedaluwarsa',          128000, NULL,                      NULL,              NULL,                              'sewa_deposit', NULL),
(10, 'dibatalkan',           280000, NULL,                      NULL,              NULL,                              'sewa_deposit', NULL),
(11, 'terverifikasi',        360000, @h - INTERVAL 768 HOUR,    'virtual_account', NULL,                              'sewa_deposit', 1),
(12, 'terverifikasi',        320000, @h - INTERVAL 384 HOUR,    'qris', 'uploads/pembayaran/bukti-12.png','sewa_deposit', 2),
(12, 'menunggu_pembayaran',  800000, NULL,                      NULL,              NULL,                              'denda',        NULL),
(3,  'menunggu_pembayaran',  250000, NULL,                      NULL,              NULL,                              'denda',        NULL),
(11, 'terverifikasi',        135000, @h - INTERVAL 29 DAY + INTERVAL 6 HOUR, 'qris', NULL,                          'denda',        1);

-- ---------------------------------------------------------------- Transaksi (serah terima)
INSERT INTO transaksi (id_reservasi, tgl_pengambilan, tgl_pengembalian, odometer_awal, odometer_akhir, bbm_awal, bbm_akhir, kondisi_pengembalian, denda_keterlambatan, denda_kerusakan, denda_bbm, total_bayar, id_admin) VALUES
(1,  @h - INTERVAL 57 HOUR + INTERVAL 10 MINUTE, NULL, 24150, NULL, 100, NULL, NULL, 0, 0, 0, 0, 1),
(2,  @h - INTERVAL 24 HOUR + INTERVAL 5 MINUTE,  NULL, 18320, NULL, 100, NULL, NULL, 0, 0, 0, 0, 2),
(3,  @h - INTERVAL 72 HOUR,  @h - INTERVAL 24 HOUR + INTERVAL 20 MINUTE, 30100, 30540, 100, 100, 'rusak_ringan', 0, 250000, 0, 1210000, 1),
(4,  @h - INTERVAL 10 DAY,   @h - INTERVAL 7 DAY - INTERVAL 15 MINUTE,  12880, 13410, 100, 100, 'baik',         0,      0, 0, 1188000, 1),
(5,  @h - INTERVAL 8 DAY,    @h - INTERVAL 7 DAY + INTERVAL 30 MINUTE,  40210, 40395, 100, 100, 'baik',         0,      0, 0,  376000, 2),
(11, @h - INTERVAL 30 DAY,   @h - INTERVAL 29 DAY + INTERVAL 3 HOUR,    20550, 20830, 100, NULL, 'baik',    135000,      0,      0, 495000, 1),
(12, @h - INTERVAL 14 DAY,   @h - INTERVAL 13 DAY + INTERVAL 30 MINUTE,  8800,  9120, 100, NULL, 'rusak_berat',  0, 800000,      0, 1120000, 2);
