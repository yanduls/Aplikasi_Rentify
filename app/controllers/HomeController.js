'use strict';

const Controller = require('../core/controller');
const DB = require('../core/database');
const Kategori = require('../models/Kategori');
const Kendaraan = require('../models/Kendaraan');

class HomeController extends Controller {
  async index() {
    const angka = await DB.one(
      `SELECT (SELECT COUNT(*) FROM kendaraan WHERE status_kendaraan <> 'nonaktif') AS armada,
              (SELECT COUNT(*) FROM reservasi WHERE status_reservasi = 'selesai') AS sewa_selesai`
    );
    return this.view('home/index', {
      title: 'Sewa Motor & Mobil Mudah dan Transparan',
      populer: await Kendaraan.populer(3),
      angka,
      kategori: await Kategori.tampilkanKategori(),
    });
  }
}

module.exports = HomeController;
