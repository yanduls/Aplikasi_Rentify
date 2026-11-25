'use strict';

const Controller = require('../../core/controller');
const Auth = require('../../core/auth');
const DB = require('../../core/database');
const { AturanBisnis } = require('../../core/errors');
const Pembayaran = require('../../models/Pembayaran');
const { input, flash, redirect } = require('../../core/helpers');

/** Kelompokkan hasil "SELECT kolom, COUNT(*) n ... GROUP BY kolom" menjadi { nilai: n }. */
function hitungPer(rows, kolom) {
  const out = {};
  for (const r of rows) out[r[kolom]] = Number(r.n);
  return out;
}

/** Verifikasi pembayaran (Admin "memverifikasi" Pembayaran). */
class PembayaranController extends Controller {
  async index() {
    const status = Pembayaran.STATUS.includes(input('status')) ? input('status') : (input('status') === 'semua' ? 'semua' : 'menunggu_verifikasi');
    return this.view('admin/pembayaran', {
      title: 'Verifikasi Pembayaran',
      crumb: 'Verifikasi Pembayaran',
      status,
      rows: await Pembayaran.antrean(status),
      hitung: hitungPer(await DB.all('SELECT status_pembayaran, COUNT(*) n FROM pembayaran GROUP BY status_pembayaran'), 'status_pembayaran'),
    }, 'admin');
  }

  async verifikasi() {
    try {
      await Pembayaran.verifikasiPembayaran(this.intParam('id'), Number(Auth.adminId()));
      flash('success', 'Pembayaran terverifikasi. Reservasi terkonfirmasi.');
    } catch (e) {
      if (!(e instanceof AturanBisnis)) throw e;
      flash('error', e.message);
    }
    redirect('admin/pembayaran', { status: input('kembali') });
  }

  async tolak() {
    try {
      await Pembayaran.tolak(this.intParam('id'), Number(Auth.adminId()));
      flash('success', 'Pembayaran ditolak. Penyewa diberi batas waktu baru untuk mengirim ulang.');
    } catch (e) {
      if (!(e instanceof AturanBisnis)) throw e;
      flash('error', e.message);
    }
    redirect('admin/pembayaran', { status: input('kembali') });
  }
}

PembayaranController.hitungPer = hitungPer;

module.exports = PembayaranController;
