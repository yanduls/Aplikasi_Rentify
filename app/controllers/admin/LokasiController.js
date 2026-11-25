'use strict';

const Controller = require('../../core/controller');
const Kendaraan = require('../../models/Kendaraan');
const { config, intval, time, strtotime, tgl, url, nama_kendaraan } = require('../../core/helpers');

/** Lokasi Armada: titik lokasi terakhir unit yang sedang disewa (bukan pelacakan real time). */
class LokasiController extends Controller {
  async index() {
    const basi = intval(config('gps.basi_menit', 60));
    const rows = await Kendaraan.lokasiDisewa();
    const titik = [];
    for (const v of rows) {
      if (v.lokasi_lat === null || v.lokasi_lng === null) {
        continue;
      }
      titik.push({
        id: Number(v.id_kendaraan),
        lat: Number(v.lokasi_lat),
        lng: Number(v.lokasi_lng),
        nama: nama_kendaraan(v),
        plat: v.plat_nomor,
        jenis: v.jenis_kendaraan,
        penyewa: v.nama_lengkap,
        kode: v.kode_reservasi,
        kembali: tgl(v.tanggal_selesai),
        waktu: tgl(v.lokasi_diperbarui),
        basi: (strtotime(String(v.lokasi_diperbarui ?? '')) || 0) < time() - basi * 60,
        detail: url('admin/transaksi/detail', { id: v.id_reservasi }),
      });
    }
    return this.view('admin/lokasi', {
      title: 'Lokasi Armada',
      crumb: 'Lokasi Armada',
      rows,
      titik,
      basi,
      pusat: config('gps.pusat_peta', [-6.2297465, 106.8295210]),
    }, 'admin');
  }
}

module.exports = LokasiController;
