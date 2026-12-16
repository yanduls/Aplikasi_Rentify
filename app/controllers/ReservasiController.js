'use strict';

const Controller = require('../core/controller');
const Auth = require('../core/auth');
const Upload = require('../core/upload');
const { AturanBisnis } = require('../core/errors');
const Kendaraan = require('../models/Kendaraan');
const Pembayaran = require('../models/Pembayaran');
const Reservasi = require('../models/Reservasi');
const Transaksi = require('../models/Transaksi');
const User = require('../models/User');
const { waktu } = require('./KatalogController');
const { input, flash, redirect, dt_input } = require('../core/helpers');

class ReservasiController extends Controller {
  /** Tahap 2 dari 3: verifikasi dokumen & konfirmasi biaya. */
  async checkout() {
    let v = await Kendaraan.find(this.intParam('id'));
    if (!v || v.status_kendaraan === 'nonaktif') {
      this.notFound('Kendaraan tidak ditemukan.');
    }
    const mulai = waktu(input('mulai'));
    const selesai = waktu(input('selesai'));
    if (!mulai || !selesai) {
      flash('info', 'Pilih jadwal sewa terlebih dahulu.');
      redirect('kendaraan', { id: v.id_kendaraan });
    }
    const u = Auth.user();
    const biaya = Reservasi.hitungBiayaSewa(v, mulai, selesai);
    const unitPilih = biaya.ok ? await Kendaraan.pilihUnit(Number(v.id_kendaraan), mulai, selesai) : null;
    const tersedia = unitPilih !== null;
    if (unitPilih !== null && unitPilih !== Number(v.id_kendaraan)) {
      v = (await Kendaraan.find(unitPilih)) ?? v;
    }
    const alasan = !biaya.ok ? biaya.error : (!tersedia ? 'Unit sudah dipesan pada sebagian periode ini. Pilih jadwal lain.' : User.syaratSewa(u, v, selesai));

    return this.view('reservasi/checkout', {
      title: 'Verifikasi & Konfirmasi Biaya',
      v,
      u,
      mulai,
      selesai,
      biaya,
      alasan,
    });
  }

  async store() {
    const id = this.intParam('id_kendaraan');
    const mulai = waktu(input('mulai'));
    const selesai = waktu(input('selesai'));
    const back = { id, mulai: dt_input(mulai), selesai: dt_input(selesai) };
    if (input('setuju') !== '1') {
      flash('error', 'Centang persetujuan ketentuan sewa terlebih dahulu.');
      redirect('checkout', back);
    }
    let r;
    try {
      // Unit dipilihkan otomatis dari model yang sama yang masih kosong pada periode ini.
      const unit = mulai && selesai ? await Kendaraan.pilihUnit(id, mulai, selesai) : null;
      r = await Reservasi.buat(Auth.user(), unit ?? id, String(mulai ?? ''), String(selesai ?? ''));
    } catch (e) {
      if (!(e instanceof AturanBisnis)) throw e;
      flash('error', e.message);
      redirect('checkout', back);
    }
    flash('success', 'Reservasi ' + r.kode_reservasi + ' dibuat. Selesaikan pembayaran sebelum batas waktu.');
    redirect('reservasi/detail', { kode: r.kode_reservasi });
  }

  /** Reservasi Saya (User.lihatRiwayat). */
  async index() {
    const tab = ['aktif', 'selesai', 'batal'].includes(input('tab')) ? input('tab') : null;
    const uid = Number(Auth.id());
    return this.view('reservasi/index', {
      title: 'Reservasi Saya',
      tab,
      rows: await User.lihatRiwayat(uid, tab),
      semua: await User.lihatRiwayat(uid),
    });
  }

  async milik() {
    const r = await Reservasi.findByKode(String(input('kode', '')));
    if (!r || Number(r.id_user) !== Number(Auth.id())) {
      this.notFound('Reservasi tidak ditemukan.');
    }
    return r;
  }

  async show() {
    const r = await this.milik();
    const id = Number(r.id_reservasi);
    const tagihan = await Pembayaran.tagihanAktif(id);
    const bank = Pembayaran.BANK_VA.includes(input('bank')) ? input('bank') : 'BCA';
    const metode = Pembayaran.METODE.includes(input('metode')) ? input('metode') : 'qris';
    return this.view('reservasi/show', {
      title: 'Reservasi #' + r.kode_reservasi,
      r,
      tagihan,
      pembayaran: await Pembayaran.untukReservasi(id),
      transaksi: await Transaksi.untukReservasi(id),
      bank,
      metode,
      va: tagihan ? Pembayaran.nomorVA(bank, r, tagihan) : null,
    });
  }

  /** Pembayaran.prosesPembayaran() + unggahBukti(). */
  async bayar() {
    const r = await this.milik();
    const p = await Pembayaran.find(this.intParam('id_pembayaran'));
    if (!p || Number(p.id_reservasi) !== Number(r.id_reservasi)) {
      this.notFound('Tagihan tidak ditemukan.');
    }
    const metode = String(input('metode', ''));
    const back = { kode: r.kode_reservasi, metode, bank: input('bank') };
    if (!Upload.ada('bukti_pembayaran') && !this.req.uploadError) {
      flash('error', 'Unggah bukti pembayaran terlebih dahulu sebelum konfirmasi.');
      redirect('reservasi/detail', back);
    }
    const [bukti, err] = Upload.store('bukti_pembayaran', 'pembayaran', true, false);
    if (err || !bukti) {
      flash('error', err || 'Unggah bukti pembayaran terlebih dahulu sebelum konfirmasi.');
      redirect('reservasi/detail', back);
    }
    try {
      await Pembayaran.prosesPembayaran(Number(p.id_pembayaran), metode, bukti);
    } catch (e) {
      if (!(e instanceof AturanBisnis)) throw e;
      flash('error', e.message);
      redirect('reservasi/detail', back);
    }
    flash('success', 'Konfirmasi pembayaran terkirim. Tim verifikator Rentify akan memeriksanya segera.');
    redirect('reservasi/detail', { kode: r.kode_reservasi });
  }

  async batal() {
    const r = await this.milik();
    try {
      await Reservasi.batalkanOlehUser(r);
    } catch (e) {
      if (!(e instanceof AturanBisnis)) throw e;
      flash('error', e.message);
      redirect('reservasi/detail', { kode: r.kode_reservasi });
    }
    flash('success', 'Reservasi ' + r.kode_reservasi + ' dibatalkan.');
    redirect('reservasi');
  }
}

module.exports = ReservasiController;
