'use strict';

const Controller = require('../core/controller');
const Auth = require('../core/auth');
const Session = require('../core/session');
const Upload = require('../core/upload');
const Validator = require('../core/validator');
const Admin = require('../models/Admin');
const User = require('../models/User');
const { session } = require('../core/context');
const { input, flash, redirect, redirect_to, absolute_url, config, date, strtotime } = require('../core/helpers');

class AuthController extends Controller {
  async loginForm() {
    const peran = input('peran') === 'admin' ? 'admin' : 'penyewa';
    if (peran === 'admin' && Auth.admin()) {
      redirect('admin');
    }
    return this.view('auth/login', { title: 'Masuk', peran }, 'auth');
  }

  async login() {
    const peran = input('peran') === 'admin' ? 'admin' : 'penyewa';
    const email = String(input('email', ''));
    const password = String(this.post.password ?? '');
    const v = new Validator(this.post).required('email', 'Email').email('email').required('password', 'Kata sandi');
    if (v.fails()) {
      this.backWithErrors(v.errors(), 'login', { peran: peran === 'admin' ? 'admin' : null });
    }

    if (peran === 'admin') {
      const hasil = await Admin.login(email, password);
      if (typeof hasil === 'string') {
        this.backWithErrors({ email: hasil }, 'login', { peran: 'admin' });
      }
      flash('success', 'Selamat datang, ' + hasil.nama + '.');
      const to = session().intended_admin || null;
      delete session().intended_admin;
      to ? redirect_to(to) : redirect('admin');
    }

    const hasil = await User.login(email, password);
    if (typeof hasil === 'string') {
      this.backWithErrors({ email: hasil }, 'login');
    }
    flash('success', 'Selamat datang kembali, ' + String(hasil.nama_lengkap).trim().split(' ')[0] + '.');
    const to = session().intended || null;
    delete session().intended;
    to ? redirect_to(to) : redirect('reservasi');
  }

  async logout() {
    await User.logout();
    flash('info', 'Anda sudah keluar dari akun penyewa.');
    redirect('home');
  }

  async logoutAdmin() {
    await Admin.logout();
    flash('info', 'Anda sudah keluar dari portal pengelola.');
    redirect('login', { peran: 'admin' });
  }

  async daftarForm() {
    return this.view('auth/daftar', { title: 'Daftar Akun' }, 'auth');
  }

  /** User.daftar() */
  async daftar() {
    const inp = { ...this.post };
    inp.nik = String(inp.nik ?? '').replace(/\D/g, '');
    const v = new Validator(inp)
      .required('nama_lengkap', 'Nama lengkap').max('nama_lengkap', 120, 'Nama lengkap')
      .required('email', 'Email').email('email')
      .required('no_telepon', 'Nomor telepon').phone('no_telepon')
      .required('password', 'Kata sandi').min('password', 8, 'Kata sandi')
      .same('password', 'password_confirmation', 'Konfirmasi kata sandi tidak cocok.')
      .required('alamat', 'Alamat domisili').min('alamat', 10, 'Alamat domisili')
      .required('nik', 'NIK').digits('nik', 16, 'NIK')
      .required('jenis_sim', 'Jenis SIM').in('jenis_sim', User.JENIS_SIM, 'Jenis SIM')
      .required('no_sim', 'Nomor SIM')
      .required('masa_berlaku_sim', 'Masa berlaku SIM').date('masa_berlaku_sim', 'Masa berlaku SIM');
    inp.no_sim = String(inp.no_sim ?? '').replace(/[\s-]/g, '');
    v.custom(!inp.no_sim || /^\d{14}$/.test(inp.no_sim), 'no_sim', 'No. SIM harus 14 digit');
    v.custom(!v.value('masa_berlaku_sim') || strtotime(v.value('masa_berlaku_sim')) >= strtotime('today'), 'masa_berlaku_sim', 'SIM sudah tidak berlaku. Perpanjang SIM terlebih dahulu.');
    v.custom(!(await User.emailDipakai(String(inp.email ?? ''))), 'email', 'Email ini sudah terdaftar. Silakan masuk.');
    v.custom(!(await User.nikDipakai(inp.nik)), 'nik', 'NIK ini sudah terdaftar pada akun lain.');
    v.custom(Upload.ada('foto_ktp'), 'foto_ktp', 'Unggah foto e-KTP.');
    v.custom(Upload.ada('foto_sim'), 'foto_sim', 'Unggah foto SIM.');
    v.custom((inp.setuju ?? '') === '1', 'setuju', 'Setujui syarat & ketentuan untuk mendaftar.');
    if (v.fails()) {
      this.backWithErrors(v.errors(), 'daftar');
    }

    const [ktp, e1] = Upload.store('foto_ktp', 'dokumen', true, true);
    const [sim, e2] = Upload.store('foto_sim', 'dokumen', true, true);
    if (e1 || e2) {
      const errs = {};
      if (e1) errs.foto_ktp = e1;
      if (e2) errs.foto_sim = e2;
      this.backWithErrors(errs, 'daftar');
    }

    const id = await User.daftar({
      nama_lengkap: String(inp.nama_lengkap).trim(),
      email: String(inp.email).trim(),
      password: inp.password,
      no_telepon: String(inp.no_telepon).replace(/[\s-]/g, ''),
      alamat: String(inp.alamat).trim(),
      nik: inp.nik,
      jenis_sim: inp.jenis_sim,
      foto_ktp: ktp,
      foto_sim: sim,
      no_sim: String(inp.no_sim).trim(),
      masa_berlaku_sim: date('Y-m-d', strtotime(inp.masa_berlaku_sim)),
    });
    await Auth.loginUser(await User.find(id));
    flash('success', 'Akun Rentify berhasil dibuat. Dokumen KTP & SIM Anda sedang diverifikasi admin (maks. 1×24 jam); setelah itu Anda bisa langsung memesan.');
    redirect('profil');
  }

  async lupaForm() {
    const link = session()._reset_link || null;
    delete session()._reset_link;
    return this.view('auth/lupa', { title: 'Lupa Kata Sandi', link }, 'auth');
  }

  async lupa() {
    const v = new Validator(this.post).required('email', 'Email').email('email');
    if (v.fails()) {
      this.backWithErrors(v.errors(), 'lupa-sandi');
    }
    const u = await User.findByEmail(v.value('email'));
    if (u) {
      const link = absolute_url('reset-sandi', { token: User.buatTokenReset(u) });
      console.log('[Rentify] Tautan reset sandi untuk ' + u.email + ': ' + link);
      if (config('app.env') === 'local') {
        // tanpa server email: tampilkan tautan di layar pada mode lokal
        session()._reset_link = link;
      }
    }
    flash('info', 'Jika email tersebut terdaftar, tautan atur ulang kata sandi sudah dikirim dan berlaku 60 menit.');
    redirect('lupa-sandi');
  }

  async resetForm() {
    const token = String(input('token', ''));
    return this.view('auth/reset', { title: 'Atur Ulang Kata Sandi', token, valid: (await User.cekTokenReset(token)) !== null }, 'auth');
  }

  async reset() {
    const token = String(input('token', ''));
    const u = await User.cekTokenReset(token);
    if (!u) {
      flash('error', 'Tautan atur ulang sudah tidak berlaku. Minta tautan baru.');
      redirect('lupa-sandi');
    }
    const v = new Validator(this.post).required('password', 'Kata sandi baru').min('password', 8, 'Kata sandi baru')
      .same('password', 'password_confirmation', 'Konfirmasi kata sandi tidak cocok.');
    if (v.fails()) {
      this.backWithErrors(v.errors(), 'reset-sandi', { token });
    }
    await User.ubahPassword(Number(u.id_user), String(this.post.password));
    Session.clearOld();
    flash('success', 'Kata sandi diperbarui. Silakan masuk dengan kata sandi baru.');
    redirect('login');
  }
}

module.exports = AuthController;
