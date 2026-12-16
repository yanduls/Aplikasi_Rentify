'use strict';

const crypto = require('crypto');
const DB = require('../core/database');
const { AturanBisnis } = require('../core/errors');
const { config, date, time, strtotime, durasi, intval } = require('../core/helpers');

/**
 * Class diagram: Reservasi
 *  - id_reservasi, kode_reservasi, tgl_mulai, tgl_selesai, durasi_hari, biaya_sewa,
 *    batas_pembayaran, status_reservasi, id_user, id_kendaraan
 *  + hitungBiayaSewa() + ubahStatus()
 */
const STATUS = ['menunggu_pembayaran', 'menunggu_verifikasi', 'dikonfirmasi', 'berjalan', 'selesai', 'dibatalkan', 'kedaluwarsa'];

const SELECT = `SELECT r.*, v.merek, v.model, v.plat_nomor, v.tahun, v.foto_kendaraan, v.hargaSewa_perJam,
            v.transmisi, v.bahan_bakar, v.kapasitas_penumpang, v.status_kendaraan, k.nama_kategori, k.jenis_kendaraan,
            u.nama_lengkap, u.email, u.no_telepon, u.nik, u.jenis_sim, u.status_akun
        FROM reservasi r
        JOIN kendaraan v ON v.id_kendaraan = r.id_kendaraan
        JOIN kategori k ON k.id_kategori = v.id_kategori
        JOIN \`user\` u ON u.id_user = r.id_user`;

/**
 * Hitung biaya sewa:
 *  - total jam dibulatkan ke atas,
 *  - setiap 24 jam penuh memakai tarif paket harian (8 x tarif per jam),
 *  - sisa jam x tarif per jam, maksimal satu tarif paket harian,
 *  - diskon long-trip untuk sewa >= 72 jam.
 */
function hitungBiayaSewa(kendaraan, mulai, selesai) {
  const tMulai = strtotime(mulai);
  const tSelesai = strtotime(selesai);
  const out = { ok: false, error: null };
  if (!tMulai || !tSelesai) {
    return { ok: false, error: 'Isi tanggal & jam mulai dan selesai sewa.' };
  }
  if (tMulai < time() + 30 * 60) {
    return { ok: false, error: 'Waktu mulai sewa minimal 30 menit dari sekarang.' };
  }
  if (tSelesai <= tMulai) {
    return { ok: false, error: 'Waktu selesai harus setelah waktu mulai.' };
  }
  const jam = Math.ceil((tSelesai - tMulai) / 3600);
  const min = intval(kendaraan.durasi_min);
  const max = intval(kendaraan.durasi_max);
  if (jam < min) {
    out.error = `Durasi minimal sewa unit ini ${min} jam.`;
  } else if (jam > max) {
    out.error = 'Durasi maksimal sewa unit ini ' + durasi(max) + '.';
  }

  const tarif = Number(kendaraan.hargaSewa_perJam);
  const paket = tarif * intval(config('aturan.paket_harian_kali', 8));
  const hari = Math.trunc(jam / 24);
  const sisa = jam % 24;
  const biayaHari = hari * paket;
  const biayaSisa = Math.min(sisa * tarif, paket);
  const subtotal = biayaHari + biayaSisa;

  const aturanDiskon = config('aturan.diskon_long_trip', { min_jam: 72, persen: 10 });
  const diskonPersen = jam >= intval(aturanDiskon.min_jam) ? intval(aturanDiskon.persen) : 0;
  const diskon = Math.round(subtotal * diskonPersen / 100);
  const biaya = subtotal - diskon;

  return {
    ...out,
    ok: out.error === null,
    jam,
    durasi_hari: Math.ceil(jam / 24),
    tarif,
    paket_harian: paket,
    hari_penuh: hari,
    sisa_jam: sisa,
    biaya_hari: biayaHari,
    biaya_sisa: biayaSisa,
    subtotal,
    diskon_persen: diskonPersen,
    diskon,
    biaya_sewa: biaya,
    total: biaya,
  };
}

async function ubahStatus(id, status) {
  if (!STATUS.includes(status)) {
    return false;
  }
  return (await DB.update('reservasi', { status_reservasi: status }, 'id_reservasi = :id', { id })) >= 0;
}

/**
 * User "membuat" Reservasi. Sekaligus membuat Pembayaran awal (biaya sewa)
 * dalam satu transaksi database.
 */
async function buat(user, idKendaraan, mulai, selesai) {
  const User = require('./User');
  const Kendaraan = require('./Kendaraan');
  return DB.transaction(async () => {
    // Kunci baris kendaraan agar dua pemesanan bersamaan tidak lolos cek ketersediaan.
    const v = await DB.one('SELECT v.*, k.jenis_kendaraan FROM kendaraan v JOIN kategori k ON k.id_kategori = v.id_kategori WHERE v.id_kendaraan = ? FOR UPDATE', [idKendaraan]);
    if (!v) {
      throw new AturanBisnis('Kendaraan tidak ditemukan.');
    }
    const alasan = User.syaratSewa(user, v, selesai);
    if (alasan) {
      throw new AturanBisnis(alasan);
    }
    const biaya = hitungBiayaSewa(v, mulai, selesai);
    if (!biaya.ok) {
      throw new AturanBisnis(biaya.error);
    }
    if (!(await Kendaraan.cekKetersediaan(idKendaraan, mulai, selesai))) {
      throw new AturanBisnis('Maaf, unit ini sudah dipesan pada sebagian periode tersebut. Pilih jadwal lain.');
    }

    const id = await DB.insert('reservasi', {
      kode_reservasi: await kodeBaru(),
      id_user: user.id_user,
      id_kendaraan: idKendaraan,
      tanggal_mulai: date('Y-m-d H:i:s', strtotime(mulai)),
      tanggal_selesai: date('Y-m-d H:i:s', strtotime(selesai)),
      batas_pembayaran: date('Y-m-d H:i:s', time() + 60 * intval(config('aturan.batas_bayar_menit', 60))),
      durasi_hari: biaya.durasi_hari,
      status_reservasi: 'menunggu_pembayaran',
      biaya_sewa: biaya.biaya_sewa,
    });
    await DB.insert('pembayaran', {
      id_reservasi: id,
      status_pembayaran: 'menunggu_pembayaran',
      jumlah_pembayaran: biaya.total,
      jenis_pembayaran: 'sewa_deposit',
    });
    return find(id);
  });
}

async function kodeBaru() {
  let kode;
  do {
    kode = 'RN-' + date('Ymd') + '-' + crypto.randomInt(1000, 10000);
  } while (await DB.value('SELECT 1 FROM reservasi WHERE kode_reservasi = ?', [kode]));
  return kode;
}

async function find(id) {
  return DB.one(SELECT + ' WHERE r.id_reservasi = ?', [id]);
}

async function findByKode(kode) {
  return DB.one(SELECT + ' WHERE r.kode_reservasi = ?', [kode]);
}

/** Daftar reservasi untuk panel admin. */
async function semua(f = {}, limit = 200) {
  const where = ['1=1'];
  const params = {};
  if (STATUS.includes(f.status || '')) {
    where.push('r.status_reservasi = :st');
    params.st = f.status;
  }
  if ((f.q ?? '') !== '') {
    where.push('(r.kode_reservasi LIKE :q1 OR v.plat_nomor LIKE :q2 OR u.nama_lengkap LIKE :q3 OR CONCAT(v.merek," ",v.model) LIKE :q4)');
    const like = '%' + f.q + '%';
    Object.assign(params, { q1: like, q2: like, q3: like, q4: like });
  }
  return DB.all(SELECT + ' WHERE ' + where.join(' AND ') + ' ORDER BY r.id_reservasi DESC LIMIT ' + intval(limit), params);
}

/**
 * Antrean serah terima hari ini: pengambilan (dikonfirmasi) & pengembalian (berjalan)
 * yang jatuh tempo s.d. hari ini, termasuk yang terlambat, plus reservasi yang baru selesai hari ini.
 */
async function antreanSerahTerima() {
  const sql = SELECT.replace('FROM reservasi r', `, t.tgl_pengembalian AS tgl_kembali,
               CASE WHEN r.status_reservasi = 'dikonfirmasi' THEN r.tanggal_mulai ELSE r.tanggal_selesai END AS jadwal
            FROM reservasi r`)
    + ` LEFT JOIN transaksi t ON t.id_reservasi = r.id_reservasi
       WHERE (r.status_reservasi = 'berjalan' AND r.tanggal_selesai < CURDATE() + INTERVAL 1 DAY)
          OR (r.status_reservasi = 'dikonfirmasi' AND r.tanggal_mulai < CURDATE() + INTERVAL 1 DAY)
          OR (r.status_reservasi = 'selesai' AND t.tgl_pengembalian >= CURDATE())
       ORDER BY FIELD(r.status_reservasi, 'berjalan', 'dikonfirmasi', 'selesai'), jadwal`;
  return DB.all(sql);
}

async function kedaluwarsakan() {
  const ids = await DB.all("SELECT id_reservasi FROM reservasi WHERE status_reservasi = 'menunggu_pembayaran' AND batas_pembayaran <= NOW()");
  for (const row of ids) {
    const id = Number(row.id_reservasi);
    await DB.transaction(async () => {
      await ubahStatus(id, 'kedaluwarsa');
      await DB.query("UPDATE pembayaran SET status_pembayaran = 'kedaluwarsa' WHERE id_reservasi = ? AND status_pembayaran IN ('menunggu_pembayaran','ditolak')", [id]);
    });
  }
  return ids.length;
}

/** Penyewa membatalkan reservasi yang belum dibayar. */
async function batalkanOlehUser(r) {
  if (r.status_reservasi !== 'menunggu_pembayaran') {
    throw new AturanBisnis('Reservasi yang sudah dibayar hanya bisa dibatalkan melalui CS Rentify.');
  }
  await DB.transaction(async () => {
    await ubahStatus(Number(r.id_reservasi), 'dibatalkan');
    await DB.query("UPDATE pembayaran SET status_pembayaran = 'dibatalkan' WHERE id_reservasi = ? AND status_pembayaran IN ('menunggu_pembayaran','ditolak')", [r.id_reservasi]);
  });
}

/**
 * Admin membatalkan reservasi terkonfirmasi (permintaan penyewa via CS / unit bermasalah).
 */
async function batalkanOlehAdmin(r, idAdmin) {
  if (!['dikonfirmasi', 'menunggu_verifikasi', 'menunggu_pembayaran'].includes(r.status_reservasi)) {
    throw new AturanBisnis('Hanya reservasi yang belum diambil yang bisa dibatalkan.');
  }
  await DB.transaction(async () => {
    const id = Number(r.id_reservasi);
    await ubahStatus(id, 'dibatalkan');
    await DB.query("UPDATE pembayaran SET status_pembayaran = 'dibatalkan', id_admin = ? WHERE id_reservasi = ? AND status_pembayaran IN ('menunggu_pembayaran','menunggu_verifikasi','ditolak')", [idAdmin, id]);
  });
}

/** Langkah-langkah untuk tampilan linimasa status. */
function linimasa(r) {
  const urut = { menunggu_pembayaran: 0, menunggu_verifikasi: 1, dikonfirmasi: 2, berjalan: 3, selesai: 4 };
  const pos = urut[r.status_reservasi] ?? -1;
  const steps = [
    ['Reservasi dibuat', 'receipt_long'],
    ['Pembayaran dikirim', 'payments'],
    ['Diverifikasi admin', 'verified'],
    ['Unit diambil', 'key'],
    ['Sewa selesai', 'task_alt'],
  ];
  steps.forEach((st, i) => {
    st[2] = pos >= i ? 'done' : (pos + 1 === i ? 'current' : 'todo');
    if (pos === -1) {
      st[2] = i === 0 ? 'done' : 'todo';
    }
  });
  return steps;
}

function terlambat(r) {
  return r.status_reservasi === 'berjalan' && strtotime(r.tanggal_selesai) < time();
}

module.exports = {
  STATUS, hitungBiayaSewa, ubahStatus, buat, find, findByKode, semua, antreanSerahTerima,
  kedaluwarsakan, batalkanOlehUser, batalkanOlehAdmin, linimasa, terlambat,
};
