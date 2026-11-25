'use strict';

const Controller = require('../core/controller');
const Auth = require('../core/auth');
const Upload = require('../core/upload');
const Validator = require('../core/validator');
const User = require('../models/User');
const { flash, redirect, date, strtotime } = require('../core/helpers');

class ProfilController extends Controller {
  async edit() {
    const u = Auth.user();
    const riwayat = await User.lihatRiwayat(Number(u.id_user));
    return this.view('profil/edit', {
      title: 'Profil Saya',
      u,
      jumlah: riwayat.length,
      selesai: riwayat.filter((r) => r.status_reservasi === 'selesai').length,
    });
  }

  /** User.ubahProfile(): data kontak. */
  async update() {
    const u = Auth.user();
    const inp = this.post;
    const v = new Validator(inp)
      .required('nama_lengkap', 'Nama lengkap').max('nama_lengkap', 120, 'Nama lengkap')
      .required('no_telepon', 'Nomor telepon').phone('no_telepon')
      .required('alamat', 'Alamat').min('alamat', 10, 'Alamat');
    if (v.fails()) {
      this.backWithErrors(v.errors(), 'profil');
    }
    await User.ubahProfile(Number(u.id_user), {
      nama_lengkap: String(inp.nama_lengkap).trim(),
      no_telepon: String(inp.no_telepon).replace(/[\s-]/g, ''),
      alamat: String(inp.alamat).trim(),
    });
    flash('success', 'Profil diperbarui.');
    redirect('profil');
  }

  /** User.ubahProfile(): dokumen legalitas (memicu verifikasi ulang bila berubah). */
  async dokumen() {
    const u = Auth.user();
    const inp = { ...this.post, no_sim: String(this.post.no_sim ?? '').replace(/[\s-]/g, '') };
    const v = new Validator(inp)
      .required('jenis_sim', 'Jenis SIM').in('jenis_sim', User.JENIS_SIM, 'Jenis SIM')
      .required('no_sim', 'Nomor SIM')
      .required('masa_berlaku_sim', 'Masa berlaku SIM').date('masa_berlaku_sim', 'Masa berlaku SIM');
    v.custom(!inp.no_sim || /^\d{14}$/.test(inp.no_sim), 'no_sim', 'No. SIM harus 14 digit');
    v.custom(!v.value('masa_berlaku_sim') || strtotime(v.value('masa_berlaku_sim')) >= strtotime('today'), 'masa_berlaku_sim', 'SIM sudah tidak berlaku.');
    if (v.fails()) {
      this.backWithErrors(v.errors(), 'profil');
    }
    const [ktp, e1] = Upload.store('foto_ktp', 'dokumen', true, true);
    const [sim, e2] = Upload.store('foto_sim', 'dokumen', true, true);
    if (e1 || e2) {
      const errs = {};
      if (e1) errs.foto_ktp = e1;
      if (e2) errs.foto_sim = e2;
      this.backWithErrors(errs, 'profil');
    }
    const data = {
      jenis_sim: v.value('jenis_sim'),
      no_sim: v.value('no_sim'),
      masa_berlaku_sim: date('Y-m-d', strtotime(v.value('masa_berlaku_sim'))),
    };
    if (ktp) data.foto_ktp = ktp;
    if (sim) data.foto_sim = sim;
    await User.ubahProfile(Number(u.id_user), data);
    const baru = await User.find(Number(u.id_user));
    flash('success', baru.status_akun === 'menunggu_verifikasi' && u.status_akun !== 'menunggu_verifikasi'
      ? 'Dokumen diperbarui dan dikirim ke admin untuk diverifikasi ulang.'
      : 'Data SIM diperbarui.');
    redirect('profil');
  }

  async password() {
    const u = Auth.user();
    const v = new Validator(this.post).required('password_lama', 'Kata sandi saat ini')
      .required('password', 'Kata sandi baru').min('password', 8, 'Kata sandi baru')
      .same('password', 'password_confirmation', 'Konfirmasi kata sandi tidak cocok.');
    v.custom(User.verifyPassword(String(this.post.password_lama ?? ''), u.password), 'password_lama', 'Kata sandi saat ini salah.');
    if (v.fails()) {
      this.backWithErrors(v.errors(), 'profil');
    }
    await User.ubahPassword(Number(u.id_user), String(this.post.password));
    flash('success', 'Kata sandi berhasil diganti.');
    redirect('profil');
  }
}

module.exports = ProfilController;
