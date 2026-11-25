'use strict';

const DB = require('../core/database');
const { AturanBisnis } = require('../core/errors');
const { config, date, time, intval } = require('../core/helpers');

/**
 * Class diagram: Pembayaran
 *  - id_pembayaran, jumlah_pembayaran, bukti_pembayaran, status_pembayaran, jenis_pembayaran,
 *    tgl_pembayaran, metode_pembayaran, id_reservasi, id_admin
 *  + unggahBukti(lokasiBukti) + verifikasiPembayaran() + prosesPembayaran()
 *  + ubahStatusPembayaran(status)
 */
const STATUS = ['menunggu_pembayaran', 'menunggu_verifikasi', 'terverifikasi', 'ditolak', 'kedaluwarsa', 'dibatalkan'];
const METODE = ['qris', 'virtual_account'];
const BANK_VA = ['BCA', 'MANDIRI', 'BNI', 'BRI'];

async function find(id) {
  return DB.one('SELECT * FROM pembayaran WHERE id_pembayaran = ?', [id]);
}

async function untukReservasi(idReservasi) {
  return DB.all(
    `SELECT p.*, a.nama AS nama_admin FROM pembayaran p LEFT JOIN admin a ON a.id_admin = p.id_admin
     WHERE p.id_reservasi = ? ORDER BY p.id_pembayaran`,
    [idReservasi]
  );
}

/** Tagihan yang masih harus dibayar penyewa (belum dibayar atau ditolak). */
async function tagihanAktif(idReservasi) {
  return DB.one(
    `SELECT * FROM pembayaran WHERE id_reservasi = ? AND status_pembayaran IN ('menunggu_pembayaran','ditolak')
     ORDER BY id_pembayaran LIMIT 1`,
    [idReservasi]
  );
}

async function unggahBukti(id, lokasiBukti) {
  return (await DB.update('pembayaran', { bukti_pembayaran: lokasiBukti }, 'id_pembayaran = :id', { id })) >= 0;
}

/**
 * Penyewa mengonfirmasi pembayaran. Pada versi lokal tidak ada gateway sungguhan,
 * jadi semua metode masuk antrean verifikasi admin. Transfer manual wajib bukti.
 */
async function prosesPembayaran(id, metode, bukti = null) {
  const Reservasi = require('./Reservasi');
  const p = await find(id);
  if (!p || !['menunggu_pembayaran', 'ditolak'].includes(p.status_pembayaran)) {
    throw new AturanBisnis('Tagihan ini tidak sedang menunggu pembayaran.');
  }
  if (!METODE.includes(metode)) {
    throw new AturanBisnis('Pilih metode pembayaran.');
  }
  await DB.transaction(async () => {
    if (bukti) {
      await unggahBukti(Number(p.id_pembayaran), bukti);
    }
    await DB.update('pembayaran', {
      metode_pembayaran: metode,
      tgl_pembayaran: date('Y-m-d H:i:s'),
      status_pembayaran: 'menunggu_verifikasi',
      id_admin: null,
    }, 'id_pembayaran = :id', { id: p.id_pembayaran });
    if (p.jenis_pembayaran === 'sewa_deposit') {
      await Reservasi.ubahStatus(Number(p.id_reservasi), 'menunggu_verifikasi');
    }
  });
}

/** Admin memverifikasi dana masuk: reservasi terkonfirmasi. */
async function verifikasiPembayaran(id, idAdmin) {
  const Reservasi = require('./Reservasi');
  const p = await find(id);
  if (!p || p.status_pembayaran !== 'menunggu_verifikasi') {
    throw new AturanBisnis('Pembayaran ini tidak sedang menunggu verifikasi.');
  }
  const r = await Reservasi.find(Number(p.id_reservasi));
  if (p.jenis_pembayaran === 'sewa_deposit' && r.status_akun !== 'aktif') {
    throw new AturanBisnis('Akun penyewa belum terverifikasi. Validasi KTP & SIM terlebih dahulu.');
  }
  await DB.transaction(async () => {
    await DB.update('pembayaran', { status_pembayaran: 'terverifikasi', id_admin: idAdmin }, 'id_pembayaran = :id', { id: p.id_pembayaran });
    if (p.jenis_pembayaran === 'sewa_deposit' && r.status_reservasi === 'menunggu_verifikasi') {
      await Reservasi.ubahStatus(Number(r.id_reservasi), 'dikonfirmasi');
    }
  });
}

/** Admin menolak bukti: penyewa mendapat batas waktu baru untuk membayar ulang. */
async function tolak(id, idAdmin) {
  const p = await find(id);
  if (!p || p.status_pembayaran !== 'menunggu_verifikasi') {
    throw new AturanBisnis('Pembayaran ini tidak sedang menunggu verifikasi.');
  }
  await DB.transaction(async () => {
    await ubahStatusPembayaran(Number(p.id_pembayaran), 'ditolak');
    await DB.update('pembayaran', { id_admin: idAdmin }, 'id_pembayaran = :id', { id: p.id_pembayaran });
    if (p.jenis_pembayaran === 'sewa_deposit') {
      await DB.update('reservasi', {
        status_reservasi: 'menunggu_pembayaran',
        batas_pembayaran: date('Y-m-d H:i:s', time() + 60 * intval(config('aturan.batas_bayar_menit', 60))),
      }, "id_reservasi = :id AND status_reservasi = 'menunggu_verifikasi'", { id: p.id_reservasi });
    }
  });
}

async function ubahStatusPembayaran(id, status) {
  if (!STATUS.includes(status)) {
    return false;
  }
  return (await DB.update('pembayaran', { status_pembayaran: status }, 'id_pembayaran = :id', { id })) >= 0;
}

/** Antrean verifikasi untuk admin. */
async function antrean(status = 'menunggu_verifikasi') {
  const params = [];
  let where = '1=1';
  if (STATUS.includes(status)) {
    where = 'p.status_pembayaran = ?';
    params.push(status);
  }
  return DB.all(
    `SELECT p.*, r.kode_reservasi, r.status_reservasi, r.tanggal_mulai, r.tanggal_selesai, r.biaya_sewa,
            u.nama_lengkap, u.status_akun, u.id_user, v.merek, v.model, v.plat_nomor, a.nama AS nama_admin
     FROM pembayaran p
     JOIN reservasi r ON r.id_reservasi = p.id_reservasi
     JOIN \`user\` u ON u.id_user = r.id_user
     JOIN kendaraan v ON v.id_kendaraan = r.id_kendaraan
     LEFT JOIN admin a ON a.id_admin = p.id_admin
     WHERE ${where} ORDER BY COALESCE(p.tgl_pembayaran, '9999-12-31') DESC, p.id_pembayaran DESC LIMIT 200`,
    params
  );
}

/** Nomor Virtual Account (simulasi): prefiks bank + nomor telepon penyewa / id reservasi. */
function nomorVA(bank, reservasi, pembayaran) {
  const prefix = config('perusahaan.va_prefix.' + bank, '8801');
  const telp = String(reservasi.no_telepon ?? '').replace(/\D/g, '').slice(-8);
  const num = prefix + String(pembayaran.id_pembayaran).padStart(4, '0') + telp.padStart(8, '0');
  return (num.match(/.{1,4}/g) || []).join(' ').trim();
}

module.exports = {
  STATUS, METODE, BANK_VA,
  find, untukReservasi, tagihanAktif, unggahBukti, prosesPembayaran, verifikasiPembayaran, tolak,
  ubahStatusPembayaran, antrean, nomorVA,
};
