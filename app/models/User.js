'use strict';

const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const DB = require('../core/database');
const Auth = require('../core/auth');
const { hashEquals } = require('../core/csrf');
const { config, time, strtotime, sim_cocok, label_sim, tgl_panjang } = require('../core/helpers');

/**
 * Class diagram: User (penyewa)
 *  - id_user, nama_lengkap, email, password, no_telepon, alamat, nik, foto_ktp, foto_sim,
 *    jenis_sim, masaBerlaku_sim, no_sim_a, no_sim_c, rekening_deposit, status_akun
 *  + daftar() + login(email, password) + ubahProfile() + lihatRiwayat() + logout()
 */
const JENIS_SIM = ['A', 'C', 'A_C'];
const STATUS = ['menunggu_verifikasi', 'aktif', 'ditolak', 'nonaktif'];
const BANK = ['BCA', 'Mandiri', 'BNI', 'BRI', 'CIMB Niaga', 'Permata', 'BSI'];

const COST = 10;

function hashPassword(plain) {
  return bcrypt.hashSync(String(plain), COST);
}

/** Cocokkan sandi dengan hash bcrypt (termasuk hash $2y$ buatan PHP). */
function verifyPassword(plain, hash) {
  if (typeof hash !== 'string' || !hash.startsWith('$2')) return false;
  try {
    return bcrypt.compareSync(String(plain), hash.replace(/^\$2y\$/, '$2b$'));
  } catch (err) {
    return false;
  }
}

function needsRehash(hash) {
  const m = /^\$2[aby]\$(\d{2})\$/.exec(String(hash));
  return !m || Number(m[1]) !== COST;
}

async function find(id) {
  return DB.one('SELECT * FROM `user` WHERE id_user = ?', [id]);
}

async function findByEmail(email) {
  return DB.one('SELECT * FROM `user` WHERE email = ?', [String(email).trim().toLowerCase()]);
}

async function emailDipakai(email, kecuali = null) {
  return !!(await DB.value('SELECT 1 FROM `user` WHERE email = ? AND id_user <> ?', [String(email).trim().toLowerCase(), kecuali ?? 0]));
}

async function nikDipakai(nik, kecuali = null) {
  return !!(await DB.value('SELECT 1 FROM `user` WHERE nik = ? AND id_user <> ?', [nik, kecuali ?? 0]));
}

function golonganSim(jenis) {
  return JENIS_SIM.includes(jenis) ? jenis.split('_') : [];
}

function validasiNomorSim(v, sebelumnya = {}) {
  const nomor = { no_sim_a: null, no_sim_c: null };
  for (const golongan of golonganSim(v.value('jenis_sim'))) {
    const field = 'no_sim_' + golongan.toLowerCase();
    const label = 'Nomor SIM ' + golongan;
    const nilai = v.value(field);
    const jumlahDigit = nilai.replace(/-/g, '').length;
    v.required(field, label).max(field, 30, label);
    v.custom(nilai === sebelumnya[field] || (/^[0-9-]+$/.test(nilai) && jumlahDigit >= 8 && jumlahDigit <= 16),
      field, label + ' berisi 8–16 digit angka (boleh dipisahkan tanda hubung).');
    nomor[field] = nilai;
  }
  return nomor;
}

function nomorSimTerdaftar(u) {
  const nomor = [['SIM A', u.no_sim_a], ['SIM C', u.no_sim_c]].filter(([, nilai]) => nilai);
  return nomor.length ? nomor : [['SIM (data lama)', u.no_sim]];
}

/** Pendaftaran penyewa baru; akun menunggu validasi KTP & SIM oleh admin. */
async function daftar(data) {
  return DB.insert('user', {
    nama_lengkap: data.nama_lengkap,
    email: String(data.email).toLowerCase(),
    password: hashPassword(data.password),
    no_telepon: data.no_telepon,
    alamat: data.alamat,
    nik: data.nik,
    jenis_sim: data.jenis_sim,
    foto_ktp: data.foto_ktp,
    foto_sim: data.foto_sim,
    no_sim_a: data.no_sim_a,
    no_sim_c: data.no_sim_c,
    masa_berlaku_sim: data.masa_berlaku_sim,
    status_akun: 'menunggu_verifikasi',
  });
}

/** @returns {Promise<object|string>} data user bila berhasil, atau pesan kesalahan */
async function login(email, password) {
  const u = await findByEmail(email);
  if (!u || !verifyPassword(password, u.password)) {
    return 'Email atau kata sandi tidak cocok.';
  }
  if (u.status_akun === 'nonaktif') {
    return 'Akun ini dinonaktifkan. Hubungi CS Rentify.';
  }
  if (needsRehash(u.password)) {
    await DB.update('user', { password: hashPassword(password) }, 'id_user = :id', { id: u.id_user });
  }
  await Auth.loginUser(u);
  return u;
}

async function logout() {
  await Auth.logoutUser();
}

/** Ubah profil. Mengganti dokumen KTP/SIM mengembalikan akun ke antrean verifikasi. */
async function ubahProfile(id, data) {
  const dokumen = ['foto_ktp', 'foto_sim', 'jenis_sim', 'no_sim', 'no_sim_a', 'no_sim_c', 'masa_berlaku_sim'];
  const allowed = ['nama_lengkap', 'no_telepon', 'alamat', 'email', ...dokumen];
  const set = {};
  for (const k of allowed) if (data[k] !== undefined) set[k] = data[k];
  const u = await find(id);
  const dokumenBerubah = dokumen.some((k) => k in set && String(set[k] ?? '') !== String(u[k] ?? ''));
  if (dokumenBerubah && ['aktif', 'ditolak'].includes(u.status_akun)) {
    set.status_akun = 'menunggu_verifikasi';
  }
  if (Object.keys(set).length) {
    await DB.update('user', set, 'id_user = :id', { id });
  }
  await Auth.refresh();
}

async function ubahPassword(id, baru) {
  await DB.update('user', { password: hashPassword(baru) }, 'id_user = :id', { id });
}

/** Riwayat reservasi milik penyewa. */
async function lihatRiwayat(id, filter = null) {
  let where = 'r.id_user = ?';
  const map = {
    aktif: "('menunggu_pembayaran','menunggu_verifikasi','dikonfirmasi','berjalan')",
    selesai: "('selesai')",
    batal: "('dibatalkan','kedaluwarsa')",
  };
  if (filter && map[filter]) {
    where += ' AND r.status_reservasi IN ' + map[filter];
  }
  return DB.all(
    `SELECT r.*, v.merek, v.model, v.plat_nomor, v.foto_kendaraan, k.nama_kategori, k.jenis_kendaraan,
            (SELECT COUNT(*) FROM pembayaran p WHERE p.id_reservasi = r.id_reservasi AND p.status_pembayaran IN ('menunggu_pembayaran','ditolak')) AS tagihan_terbuka
     FROM reservasi r
     JOIN kendaraan v ON v.id_kendaraan = r.id_kendaraan
     JOIN kategori k ON k.id_kategori = v.id_kategori
     WHERE ${where}
     ORDER BY FIELD(r.status_reservasi, 'menunggu_pembayaran', 'berjalan', 'menunggu_verifikasi', 'dikonfirmasi') DESC, r.tanggal_mulai DESC`,
    [id]
  );
}

/** Jumlah tagihan yang menunggu tindakan penyewa (titik merah di menu). */
async function perluTindakan(id) {
  return Number(await DB.value(
    `SELECT COUNT(*) FROM pembayaran p JOIN reservasi r ON r.id_reservasi = p.id_reservasi
     WHERE r.id_user = ? AND p.status_pembayaran IN ('menunggu_pembayaran','ditolak')
       AND r.status_reservasi NOT IN ('dibatalkan','kedaluwarsa')`,
    [id]
  ));
}

/**
 * Syarat sewa: akun aktif, golongan SIM cocok,
 * dan SIM masih berlaku sampai akhir masa sewa. Mengembalikan alasan bila tidak memenuhi.
 */
function syaratSewa(u, kendaraan, selesai = null) {
  if (u.status_akun === 'menunggu_verifikasi') {
    return 'Akun Anda sedang diverifikasi admin (KTP & SIM). Pemesanan bisa dilakukan setelah akun terverifikasi.';
  }
  if (u.status_akun === 'ditolak') {
    return 'Verifikasi dokumen Anda ditolak. Perbarui foto KTP/SIM di halaman Profil.';
  }
  if (u.status_akun !== 'aktif') {
    return 'Akun Anda tidak aktif.';
  }
  if (!sim_cocok(u.jenis_sim, kendaraan.jenis_kendaraan)) {
    return 'Unit ' + kendaraan.jenis_kendaraan + ' membutuhkan ' + (kendaraan.jenis_kendaraan === 'mobil' ? 'SIM A' : 'SIM C') + ', sedangkan SIM terdaftar Anda ' + label_sim(u.jenis_sim) + '.';
  }
  if (selesai && strtotime(u.masa_berlaku_sim + ' 23:59:59') < strtotime(selesai)) {
    return 'SIM Anda berlaku sampai ' + tgl_panjang(u.masa_berlaku_sim) + ', sebelum masa sewa berakhir.';
  }
  return null;
}

/* ---- Tautan reset kata sandi tanpa tabel tambahan (ditandatangani HMAC & kedaluwarsa 60 menit). ---- */

function tandaTangan(u, exp) {
  return crypto.createHmac('sha256', String(config('app.key'))).update(u.id_user + '|' + exp + '|' + u.password).digest('hex');
}

function buatTokenReset(u) {
  const exp = time() + 3600;
  const raw = u.id_user + '|' + exp + '|' + tandaTangan(u, exp);
  return Buffer.from(raw).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** Token otomatis tidak berlaku setelah kata sandi diganti karena hash sandi ikut ditandatangani. */
async function cekTokenReset(token) {
  const b64 = String(token).replace(/-/g, '+').replace(/_/g, '/');
  if (!/^[A-Za-z0-9+/]*$/.test(b64) || b64 === '') return null;
  const raw = Buffer.from(b64, 'base64').toString('utf8');
  const parts = raw.split('|');
  if (parts.length !== 3 || Number(parts[1]) < time()) {
    return null;
  }
  const u = await find(parseInt(parts[0], 10) || 0);
  if (!u) {
    return null;
  }
  return hashEquals(tandaTangan(u, parts[1]), parts[2]) ? u : null;
}

module.exports = {
  JENIS_SIM, STATUS, BANK,
  golonganSim, validasiNomorSim, nomorSimTerdaftar,
  verifyPassword, find, findByEmail, emailDipakai, nikDipakai, daftar, login, logout,
  ubahProfile, ubahPassword, lihatRiwayat, perluTindakan, syaratSewa, buatTokenReset, cekTokenReset,
};
