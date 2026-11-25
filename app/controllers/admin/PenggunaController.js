'use strict';

const Controller = require('../../core/controller');
const DB = require('../../core/database');
const Admin = require('../../models/Admin');
const User = require('../../models/User');
const { hitungPer } = require('./PembayaranController');
const { input, flash, redirect, strtotime, tgl_panjang } = require('../../core/helpers');

/** Validasi SIM & KTP (Admin.kelolaPengguna). */
class PenggunaController extends Controller {
  async index() {
    const f = { status: input('status', ''), q: Array.from(String(input('q', ''))).slice(0, 60).join('') };
    return this.view('admin/pengguna/index', {
      title: 'Validasi SIM & KTP',
      crumb: 'Validasi SIM & KTP',
      f,
      rows: await Admin.kelolaPengguna(f),
      hitung: hitungPer(await DB.all('SELECT status_akun, COUNT(*) n FROM `user` GROUP BY status_akun'), 'status_akun'),
    }, 'admin');
  }

  async show() {
    const u = await User.find(this.intParam('id'));
    if (!u) {
      this.notFound('Penyewa tidak ditemukan.');
    }
    return this.view('admin/pengguna/show', {
      title: u.nama_lengkap,
      crumb: 'Validasi SIM & KTP',
      u,
      riwayat: await User.lihatRiwayat(Number(u.id_user)),
    }, 'admin');
  }

  async status() {
    const id = this.intParam('id');
    const status = String(input('status', ''));
    const u = await User.find(id);
    if (!u || !['aktif', 'ditolak', 'nonaktif'].includes(status)) {
      this.notFound();
    }
    if (status === 'aktif' && strtotime(u.masa_berlaku_sim) < strtotime('today')) {
      flash('error', 'SIM penyewa sudah kedaluwarsa (' + tgl_panjang(u.masa_berlaku_sim) + '). Tolak verifikasi dan minta penyewa memperbarui SIM.');
      redirect('admin/pengguna/detail', { id });
    }
    await Admin.ubahStatusAkun(id, status);
    const pesan = {
      aktif: 'Akun ' + u.nama_lengkap + ' terverifikasi dan bisa memesan kendaraan.',
      ditolak: 'Verifikasi ' + u.nama_lengkap + ' ditolak. Penyewa diminta memperbarui dokumen.',
      nonaktif: 'Akun ' + u.nama_lengkap + ' dinonaktifkan.',
    }[status];
    flash('success', pesan);
    redirect('admin/pengguna/detail', { id });
  }
}

module.exports = PenggunaController;
