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
