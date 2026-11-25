'use strict';

const DashboardController = require('./controllers/admin/DashboardController');
const KategoriController = require('./controllers/admin/KategoriController');
const KendaraanController = require('./controllers/admin/KendaraanController');
const LokasiController = require('./controllers/admin/LokasiController');
const PembayaranController = require('./controllers/admin/PembayaranController');
const PenggunaController = require('./controllers/admin/PenggunaController');
const TransaksiController = require('./controllers/admin/TransaksiController');
const AuthController = require('./controllers/AuthController');
const BantuanController = require('./controllers/BantuanController');
const BerkasController = require('./controllers/BerkasController');
const GpsController = require('./controllers/GpsController');
const HomeController = require('./controllers/HomeController');
const KatalogController = require('./controllers/KatalogController');
const ProfilController = require('./controllers/ProfilController');
const ReservasiController = require('./controllers/ReservasiController');

/** @param {import('./core/router')} router */
module.exports = function routes(router) {
  // ---------- Publik
  router.get('home', [HomeController, 'index']);
  router.get('katalog', [KatalogController, 'index']);
  router.get('kendaraan', [KatalogController, 'show']);
  router.get('api/harga', [KatalogController, 'harga']);
  router.get('bantuan', [BantuanController, 'index']);

  // ---------- GPS tracker (autentikasi token, bukan sesi)
  router.post('api/gps', [GpsController, 'terima'], { csrf: false });

  // ---------- Autentikasi
  router.get('login', [AuthController, 'loginForm'], { auth: 'guest' });
  router.post('login', [AuthController, 'login']);
  router.get('daftar', [AuthController, 'daftarForm'], { auth: 'guest' });
  router.post('daftar', [AuthController, 'daftar'], { auth: 'guest' });
  router.post('keluar', [AuthController, 'logout']);
  router.get('lupa-sandi', [AuthController, 'lupaForm']);
  router.post('lupa-sandi', [AuthController, 'lupa']);
  router.get('reset-sandi', [AuthController, 'resetForm']);
  router.post('reset-sandi', [AuthController, 'reset']);

  // ---------- Penyewa (User)
  router.get('checkout', [ReservasiController, 'checkout'], { auth: 'user' });
  router.post('reservasi/buat', [ReservasiController, 'store'], { auth: 'user' });
  router.get('reservasi', [ReservasiController, 'index'], { auth: 'user' });
  router.get('reservasi/detail', [ReservasiController, 'show'], { auth: 'user' });
  router.post('reservasi/bayar', [ReservasiController, 'bayar'], { auth: 'user' });
  router.post('reservasi/batal', [ReservasiController, 'batal'], { auth: 'user' });
  router.get('profil', [ProfilController, 'edit'], { auth: 'user' });
  router.post('profil', [ProfilController, 'update'], { auth: 'user' });
  router.post('profil/dokumen', [ProfilController, 'dokumen'], { auth: 'user' });
  router.post('profil/sandi', [ProfilController, 'password'], { auth: 'user' });
  router.get('berkas', [BerkasController, 'show']);

  // ---------- Pengelola (Admin)
  router.get('admin', [DashboardController, 'index'], { auth: 'admin' });
  router.post('admin/keluar', [AuthController, 'logoutAdmin']);

  router.get('admin/transaksi', [TransaksiController, 'index'], { auth: 'admin' });
  router.get('admin/transaksi/detail', [TransaksiController, 'show'], { auth: 'admin' });
  router.post('admin/transaksi/ambil', [TransaksiController, 'ambil'], { auth: 'admin' });
  router.post('admin/transaksi/kembali', [TransaksiController, 'kembali'], { auth: 'admin' });
  router.post('admin/transaksi/batal', [TransaksiController, 'batal'], { auth: 'admin' });
  router.get('admin/api/denda', [TransaksiController, 'denda'], { auth: 'admin' });

  router.get('admin/pembayaran', [PembayaranController, 'index'], { auth: 'admin' });
  router.post('admin/pembayaran/verifikasi', [PembayaranController, 'verifikasi'], { auth: 'admin' });
  router.post('admin/pembayaran/tolak', [PembayaranController, 'tolak'], { auth: 'admin' });

  router.get('admin/lokasi', [LokasiController, 'index'], { auth: 'admin' });

  router.get('admin/pengguna', [PenggunaController, 'index'], { auth: 'admin' });
  router.get('admin/pengguna/detail', [PenggunaController, 'show'], { auth: 'admin' });
  router.post('admin/pengguna/status', [PenggunaController, 'status'], { auth: 'admin' });

  router.get('admin/kendaraan', [KendaraanController, 'index'], { auth: 'admin' });
  router.get('admin/kendaraan/form', [KendaraanController, 'form'], { auth: 'admin' });
  router.post('admin/kendaraan/simpan', [KendaraanController, 'simpan'], { auth: 'admin' });
  router.post('admin/kendaraan/status', [KendaraanController, 'status'], { auth: 'admin' });
  router.post('admin/kendaraan/hapus', [KendaraanController, 'hapus'], { auth: 'admin' });

  router.get('admin/kategori', [KategoriController, 'index'], { auth: 'admin' });
  router.post('admin/kategori/simpan', [KategoriController, 'simpan'], { auth: 'admin' });
  router.post('admin/kategori/hapus', [KategoriController, 'hapus'], { auth: 'admin' });
};
