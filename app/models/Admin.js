'use strict';

const DB = require('../core/database');
const Auth = require('../core/auth');
const { date, strtotime } = require('../core/helpers');

/**
 * Class diagram: Admin
 *  - id_admin, nama, email, password (+ no_telepon dari ERD)
 *  + login(email, password) + kelolaKendaraan() + kelolaPengguna() + kelolaTransaksi() + logout()
 */
async function find(id) {
  return DB.one('SELECT * FROM admin WHERE id_admin = ?', [id]);
}

/** @returns {Promise<object|string>} */
async function login(email, password) {
  const User = require('./User');
  const a = await DB.one('SELECT * FROM admin WHERE email = ?', [String(email).trim().toLowerCase()]);
  if (!a || !User.verifyPassword(password, a.password)) {
    return 'Email atau kata sandi pengelola tidak cocok.';
  }
  await Auth.loginAdmin(a);
  return a;
}

async function logout() {
  await Auth.logoutAdmin();
}

/** Daftar kendaraan untuk pengelolaan armada. */
async function kelolaKendaraan(f = {}) {
  const Kendaraan = require('./Kendaraan');
  const where = ['1=1'];
  const params = {};
  if (Kendaraan.STATUS.includes(f.status || '')) {
    where.push('v.status_kendaraan = :st');
    params.st = f.status;
  }
  if (f.kategori) {
    where.push('v.id_kategori = :kat');
    params.kat = Number(f.kategori);
  }
  if ((f.q ?? '') !== '') {
    where.push('(CONCAT(v.merek," ",v.model) LIKE :q1 OR v.plat_nomor LIKE :q2)');
    params.q1 = params.q2 = '%' + f.q + '%';
  }
  return DB.all(
    `SELECT v.*, k.nama_kategori, k.jenis_kendaraan, a.nama AS nama_admin,
            (SELECT COUNT(*) FROM reservasi r WHERE r.id_kendaraan = v.id_kendaraan) AS jumlah_reservasi,
            (SELECT r.kode_reservasi FROM reservasi r WHERE r.id_kendaraan = v.id_kendaraan AND r.status_reservasi = 'berjalan' LIMIT 1) AS kode_berjalan
     FROM kendaraan v JOIN kategori k ON k.id_kategori = v.id_kategori LEFT JOIN admin a ON a.id_admin = v.id_admin
     WHERE ${where.join(' AND ')} ORDER BY k.jenis_kendaraan, v.merek, v.model`,
    params
  );
}

/** Daftar penyewa untuk validasi KTP & SIM. */
async function kelolaPengguna(f = {}) {
  const User = require('./User');
  const where = ['1=1'];
  const params = {};
  if (User.STATUS.includes(f.status || '')) {
    where.push('u.status_akun = :st');
    params.st = f.status;
  }
  if ((f.q ?? '') !== '') {
    where.push('(u.nama_lengkap LIKE :q1 OR u.email LIKE :q2 OR u.nik LIKE :q3)');
    params.q1 = params.q2 = params.q3 = '%' + f.q + '%';
  }
  return DB.all(
    `SELECT u.*, (SELECT COUNT(*) FROM reservasi r WHERE r.id_user = u.id_user) AS jumlah_reservasi
     FROM \`user\` u WHERE ${where.join(' AND ')}
     ORDER BY FIELD(u.status_akun, 'menunggu_verifikasi') DESC, u.id_user DESC`,
    params
  );
}

async function ubahStatusAkun(idUser, status) {
  const User = require('./User');
  if (!User.STATUS.includes(status)) {
    return false;
  }
  return (await DB.update('user', { status_akun: status }, 'id_user = :id', { id: idUser })) >= 0;
}

/** Daftar reservasi/transaksi untuk dikelola (serah terima, settlement). */
async function kelolaTransaksi(f = {}) {
  return require('./Reservasi').semua(f);
}

/** Angka ringkasan untuk dasbor. */
async function ringkasan() {
  const row = await DB.one(
    `SELECT
       (SELECT COUNT(*) FROM reservasi WHERE status_reservasi = 'berjalan') AS unit_disewa,
       (SELECT COUNT(*) FROM transaksi WHERE DATE(tgl_pengambilan) = CURDATE()) AS diambil_hari_ini,
       (SELECT COUNT(*) FROM reservasi WHERE status_reservasi = 'berjalan' AND tanggal_selesai < CURDATE() + INTERVAL 1 DAY) AS kembali_hari_ini,
       (SELECT COUNT(*) FROM reservasi WHERE status_reservasi = 'berjalan' AND tanggal_selesai < NOW()) AS terlambat,
       (SELECT COUNT(*) FROM transaksi WHERE DATE(tgl_pengembalian) = CURDATE()) AS sudah_kembali_hari_ini,
       (SELECT COUNT(*) FROM reservasi WHERE status_reservasi = 'dikonfirmasi' AND tanggal_mulai < CURDATE() + INTERVAL 1 DAY) AS ambil_hari_ini,
       (SELECT COUNT(*) FROM pembayaran WHERE status_pembayaran = 'menunggu_verifikasi') AS verifikasi_bayar,
       (SELECT COUNT(*) FROM \`user\` WHERE status_akun = 'menunggu_verifikasi') AS verifikasi_akun,
       (SELECT COUNT(*) FROM kendaraan WHERE status_kendaraan <> 'nonaktif') AS total_unit,
       (SELECT COUNT(*) FROM kendaraan WHERE status_kendaraan = 'perawatan') AS perawatan,
       (SELECT COUNT(*) FROM kendaraan WHERE status_kendaraan <> 'nonaktif' AND LEAST(pajak_tahunan, masaBerlaku_stnk) < CURDATE() + INTERVAL 30 DAY) AS legalitas_jatuh_tempo,
       (SELECT COALESCE(SUM(biaya_sewa),0) FROM reservasi WHERE status_reservasi IN ('dikonfirmasi','berjalan','selesai') AND tanggal_mulai >= DATE_FORMAT(CURDATE(), '%Y-%m-01')) AS pendapatan_bulan_ini`
  );
  return row || {};
}

/** Jumlah reservasi baru per hari (7 hari terakhir) untuk sparkline. */
async function tren7Hari() {
  const rows = await DB.all(
    `SELECT DATE(tanggal_mulai) AS d, COUNT(*) AS n FROM reservasi
     WHERE tanggal_mulai >= CURDATE() - INTERVAL 6 DAY AND tanggal_mulai < CURDATE() + INTERVAL 1 DAY
       AND status_reservasi NOT IN ('dibatalkan','kedaluwarsa') GROUP BY DATE(tanggal_mulai)`
  );
  const map = {};
  for (const r of rows) map[r.d] = r.n;
  const out = [];
  for (let i = 6; i >= 0; i--) {
    const d = date('Y-m-d', strtotime(`-${i} day`));
    out.push(Number(map[d] ?? 0));
  }
  return out;
}

module.exports = { find, login, logout, kelolaKendaraan, kelolaPengguna, ubahStatusAkun, kelolaTransaksi, ringkasan, tren7Hari };
