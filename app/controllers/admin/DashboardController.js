'use strict';

const Controller = require('../../core/controller');
const DB = require('../../core/database');
const Admin = require('../../models/Admin');
const Pembayaran = require('../../models/Pembayaran');
const Reservasi = require('../../models/Reservasi');

/** Ringkasan Unit (dasbor pengelola). */
class DashboardController extends Controller {
  async index() {
    return this.view('admin/dashboard', {
      title: 'Ringkasan Unit',
      crumb: 'Ringkasan Unit',
      s: await Admin.ringkasan(),
      tren: await Admin.tren7Hari(),
      antrean: await Reservasi.antreanSerahTerima(),
      bayar: (await Pembayaran.antrean('menunggu_verifikasi')).slice(0, 5),
      akun: (await Admin.kelolaPengguna({ status: 'menunggu_verifikasi' })).slice(0, 5),
      legalitas: await DB.all(
        `SELECT v.*, LEAST(v.pajak_tahunan, v.masaBerlaku_stnk) AS jatuh_tempo FROM kendaraan v
         WHERE v.status_kendaraan <> 'nonaktif' AND LEAST(v.pajak_tahunan, v.masaBerlaku_stnk) < CURDATE() + INTERVAL 30 DAY
         ORDER BY jatuh_tempo`
      ),
    }, 'admin');
  }
}

module.exports = DashboardController;
