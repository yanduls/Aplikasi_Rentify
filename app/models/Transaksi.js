'use strict';

const DB = require('../core/database');
const { AturanBisnis } = require('../core/errors');
const { config, date, time, strtotime, tgl, km, intval } = require('../core/helpers');

/**
 * Class diagram: Transaksi (serah terima unit)
 *  - id_transaksi, tgl_pengambilan, tgl_pengembalian, odometer_awal, odometer_akhir, bbm_awal, bbm_akhir,
 *    kondisi_pengembalian, denda_keterlambatan, denda_kerusakan, denda_bbm, id_admin, id_reservasi
 *  + catatPengambilan() + catatPengembalian() + hitungDenda() + totalBayar()
 */
const KONDISI = ['baik', 'rusak_ringan', 'rusak_berat'];

async function untukReservasi(idReservasi) {
  return DB.one('SELECT t.*, a.nama AS nama_admin FROM transaksi t LEFT JOIN admin a ON a.id_admin = t.id_admin WHERE t.id_reservasi = ?', [idReservasi]);
}

/** Serah terima awal: unit diserahkan ke penyewa. */
async function catatPengambilan(r, data, idAdmin) {
  const Reservasi = require('./Reservasi');
  const Kendaraan = require('./Kendaraan');
  if (r.status_reservasi !== 'dikonfirmasi') {
    throw new AturanBisnis('Unit hanya bisa diserahkan untuk reservasi yang sudah terkonfirmasi.');
  }
  const paling = strtotime(r.tanggal_mulai) - 3600 * intval(config('aturan.ambil_paling_awal_jam', 24));
  if (time() < paling) {
    throw new AturanBisnis('Serah terima baru bisa dicatat mulai ' + tgl(date('Y-m-d H:i:s', paling)) + '.');
  }
  if (time() > strtotime(r.tanggal_selesai)) {
    throw new AturanBisnis('Jadwal sewa sudah lewat. Batalkan reservasi ini atau hubungi penyewa.');
  }
  if (await untukReservasi(Number(r.id_reservasi))) {
    throw new AturanBisnis('Serah terima untuk reservasi ini sudah tercatat.');
  }
  await DB.transaction(async () => {
    await DB.insert('transaksi', {
      id_reservasi: r.id_reservasi,
      tgl_pengambilan: date('Y-m-d H:i:s'),
      odometer_awal: intval(data.odometer_awal),
      bbm_awal: 0, // fitur selisih BBM dihapus; kolom dipertahankan agar skema tetap sama
      id_admin: idAdmin,
    });
    await Reservasi.ubahStatus(Number(r.id_reservasi), 'berjalan');
    await Kendaraan.ubahStatus(Number(r.id_kendaraan), 'disewa');
  });
}

/**
 * Hitung denda pengembalian.
 *  - Keterlambatan: lewat toleransi 60 menit -> setiap jam terlambat (dibulatkan ke atas) x tarif per jam.
 *  - Kerusakan: nominal hasil inspeksi admin (0 bila kondisi baik).
 */
function hitungDenda(r, tglKembali, kondisi, dendaKerusakan) {
  const telatMenit = Math.max(0, Math.floor((strtotime(tglKembali) - strtotime(r.tanggal_selesai)) / 60));
  const toleransi = intval(config('aturan.toleransi_telat_menit', 60));
  const jamTelat = telatMenit > toleransi ? Math.ceil(telatMenit / 60) : 0;
  const dendaTelat = jamTelat * Number(r.hargaSewa_perJam);

  const dendaRusak = kondisi === 'baik' ? 0 : Math.max(0, Number(dendaKerusakan) || 0);

  return {
    telat_menit: telatMenit,
    jam_telat: jamTelat,
    denda_keterlambatan: dendaTelat,
    denda_bbm: 0,
    denda_kerusakan: dendaRusak,
    total: dendaTelat + dendaRusak,
  };
}

/** Total yang ditanggung penyewa: biaya sewa + seluruh denda. */
function totalBayar(biayaSewa, denda) {
  return Number(biayaSewa) + Number(denda.denda_keterlambatan) + Number(denda.denda_kerusakan) + Number(denda.denda_bbm);
}

function totalDenda(t) {
  return Number(t.denda_keterlambatan) + Number(t.denda_kerusakan) + Number(t.denda_bbm);
}

/**
 * Inspeksi pengembalian. Menyimpan denda, menyelesaikan reservasi,
 * dan membuat tagihan denda bila ada denda.
 */
async function catatPengembalian(r, data, idAdmin) {
  const Reservasi = require('./Reservasi');
  const Kendaraan = require('./Kendaraan');
  if (r.status_reservasi !== 'berjalan') {
    throw new AturanBisnis('Pengembalian hanya bisa dicatat untuk unit yang sedang disewa.');
  }
  const t = await untukReservasi(Number(r.id_reservasi));
  if (!t || t.tgl_pengembalian) {
    throw new AturanBisnis('Data serah terima awal tidak ditemukan atau pengembalian sudah tercatat.');
  }
  const tglKembali = date('Y-m-d H:i:s', strtotime(data.tgl_pengembalian));
  if (strtotime(tglKembali) < strtotime(date('Y-m-d H:i:00', strtotime(t.tgl_pengambilan)))) {
    throw new AturanBisnis('Waktu pengembalian tidak boleh sebelum waktu pengambilan.');
  }
  if (strtotime(tglKembali) > time() + 300) {
    throw new AturanBisnis('Waktu pengembalian tidak boleh di masa depan.');
  }
  if (intval(data.odometer_akhir) < intval(t.odometer_awal)) {
    throw new AturanBisnis('Odometer akhir tidak boleh lebih kecil dari odometer awal (' + km(t.odometer_awal) + ').');
  }
  const denda = hitungDenda(r, tglKembali, data.kondisi_pengembalian, Number(data.denda_kerusakan));
  const total = totalBayar(Number(r.biaya_sewa), denda);

  await DB.transaction(async () => {
    await DB.update('transaksi', {
      tgl_pengembalian: tglKembali,
      odometer_akhir: intval(data.odometer_akhir),
      kondisi_pengembalian: data.kondisi_pengembalian,
      denda_keterlambatan: denda.denda_keterlambatan,
      denda_kerusakan: denda.denda_kerusakan,
      denda_bbm: denda.denda_bbm,
      total_bayar: total,
      id_admin: idAdmin,
    }, 'id_transaksi = :id', { id: t.id_transaksi });

    await Reservasi.ubahStatus(Number(r.id_reservasi), 'selesai');
    // Unit rusak berat langsung masuk perawatan
    await Kendaraan.ubahStatus(Number(r.id_kendaraan), data.kondisi_pengembalian === 'rusak_berat' ? 'perawatan' : 'tersedia');

    if (denda.total > 0) {
      await DB.insert('pembayaran', {
        id_reservasi: r.id_reservasi,
        status_pembayaran: 'menunggu_pembayaran',
        jumlah_pembayaran: denda.total,
        jenis_pembayaran: 'denda',
      });
    }
  });
  return denda;
}

/** Riwayat serah terima (panel admin). */
async function riwayat(limit = 50) {
  return DB.all(
    `SELECT t.*, r.kode_reservasi, u.nama_lengkap, v.merek, v.model, v.plat_nomor, a.nama AS nama_admin
     FROM transaksi t JOIN reservasi r ON r.id_reservasi = t.id_reservasi
     JOIN \`user\` u ON u.id_user = r.id_user JOIN kendaraan v ON v.id_kendaraan = r.id_kendaraan
     LEFT JOIN admin a ON a.id_admin = t.id_admin
     ORDER BY COALESCE(t.tgl_pengembalian, t.tgl_pengambilan) DESC LIMIT ${intval(limit)}`
  );
}

module.exports = { KONDISI, untukReservasi, catatPengambilan, hitungDenda, totalBayar, totalDenda, catatPengembalian, riwayat };
