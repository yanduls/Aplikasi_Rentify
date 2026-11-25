'use strict';

const Controller = require('../../core/controller');
const Auth = require('../../core/auth');
const DB = require('../../core/database');
const Validator = require('../../core/validator');
const { AturanBisnis } = require('../../core/errors');
const Admin = require('../../models/Admin');
const Kendaraan = require('../../models/Kendaraan');
const Pembayaran = require('../../models/Pembayaran');
const Reservasi = require('../../models/Reservasi');
const Transaksi = require('../../models/Transaksi');
const { hitungPer } = require('./PembayaranController');
const { input, flash, redirect, date, strtotime, intval, config, rupiah, km } = require('../../core/helpers');

/** Reservasi & serah terima: pengambilan, dan inspeksi pengembalian. */
class TransaksiController extends Controller {
  async index() {
    const f = { status: input('status', ''), q: Array.from(String(input('q', ''))).slice(0, 60).join('') };
    const hitung = hitungPer(await DB.all('SELECT status_reservasi, COUNT(*) n FROM reservasi GROUP BY status_reservasi'), 'status_reservasi');
    return this.view('admin/transaksi/index', {
      title: 'Reservasi & Serah Terima',
      crumb: 'Reservasi & Serah Terima',
      f,
      rows: await Admin.kelolaTransaksi(f),
      hitung,
    }, 'admin');
  }

  async reservasi() {
    const r = await Reservasi.find(this.intParam('id'));
    if (!r) {
      this.notFound('Reservasi tidak ditemukan.');
    }
    return r;
  }

  async show() {
    const r = await this.reservasi();
    const id = Number(r.id_reservasi);
    const t = await Transaksi.untukReservasi(id);
    let preview = null;
    if (r.status_reservasi === 'berjalan' && t) {
      preview = Transaksi.hitungDenda(r, date('Y-m-d H:i:s'), 'baik', 0);
    }
    return this.view('admin/transaksi/show', {
      title: 'Transaksi ' + r.kode_reservasi,
      crumb: 'Serah Terima & Pengembalian',
      r,
      t,
      pembayaran: await Pembayaran.untukReservasi(id),
      antrean: await Reservasi.antreanSerahTerima(),
      odoTerakhir: await Kendaraan.odometerTerakhir(Number(r.id_kendaraan)),
      preview,
    }, 'admin');
  }

  /** Transaksi.catatPengambilan() */
  async ambil() {
    const r = await this.reservasi();
    const v = new Validator(this.post).required('odometer_awal', 'Odometer awal').numeric('odometer_awal', 'Odometer awal');
    if (v.fails()) {
      this.backWithErrors(v.errors(), 'admin/transaksi/detail', { id: r.id_reservasi });
    }
    try {
      await Transaksi.catatPengambilan(r, { odometer_awal: intval(v.value('odometer_awal')) }, Number(Auth.adminId()));
    } catch (e) {
      if (!(e instanceof AturanBisnis)) throw e;
      flash('error', e.message);
      redirect('admin/transaksi/detail', { id: r.id_reservasi });
    }
    flash('success', 'Serah terima awal tercatat. Unit ' + r.plat_nomor + ' kini berstatus disewa.');
    redirect('admin/transaksi/detail', { id: r.id_reservasi });
  }

  dataPengembalian() {
    return {
      tgl_pengembalian: String(input('tgl_pengembalian', date('Y-m-d H:i'))),
      odometer_akhir: intval(input('odometer_akhir', 0)),
      kondisi_pengembalian: Transaksi.KONDISI.includes(input('kondisi_pengembalian')) ? input('kondisi_pengembalian') : 'baik',
      denda_kerusakan: Number(String(input('denda_kerusakan', '0')).replace(/\D/g, '')) || 0,
    };
  }

  /** Transaksi.catatPengembalian() + hitungDenda() */
  async kembali() {
    const r = await this.reservasi();
    const v = new Validator(this.post)
      .required('tgl_pengembalian', 'Waktu pengembalian').date('tgl_pengembalian', 'Waktu pengembalian')
      .required('odometer_akhir', 'Odometer akhir').numeric('odometer_akhir', 'Odometer akhir')
      .required('kondisi_pengembalian', 'Kondisi fisik').in('kondisi_pengembalian', Transaksi.KONDISI, 'Kondisi fisik');
    const data = this.dataPengembalian();
    v.custom(data.kondisi_pengembalian === 'baik' || data.denda_kerusakan > 0, 'denda_kerusakan', 'Isi nominal denda kerusakan sesuai hasil inspeksi.');
    if (v.fails()) {
      this.backWithErrors(v.errors(), 'admin/transaksi/detail', { id: r.id_reservasi });
    }
    let denda;
    try {
      denda = await Transaksi.catatPengembalian(r, data, Number(Auth.adminId()));
    } catch (e) {
      if (!(e instanceof AturanBisnis)) throw e;
      flash('error', e.message);
      redirect('admin/transaksi/detail', { id: r.id_reservasi });
    }
    flash('success', 'Inspeksi pengembalian tersimpan. Total denda ' + rupiah(denda.total) + '. Tagihan denda (bila ada) muncul di akun penyewa.');
    redirect('admin/transaksi/detail', { id: r.id_reservasi });
  }

  async batal() {
    const r = await this.reservasi();
    try {
      await Reservasi.batalkanOlehAdmin(r, Number(Auth.adminId()));
    } catch (e) {
      if (!(e instanceof AturanBisnis)) throw e;
      flash('error', e.message);
      redirect('admin/transaksi/detail', { id: r.id_reservasi });
    }
    flash('success', 'Reservasi ' + r.kode_reservasi + ' dibatalkan.');
    redirect('admin/transaksi/detail', { id: r.id_reservasi });
  }

  /** Kalkulator denda langsung saat admin mengisi form inspeksi. */
  async denda() {
    const r = await Reservasi.find(this.intParam('id'));
    const t = r ? await Transaksi.untukReservasi(Number(r.id_reservasi)) : null;
    if (!r || !t) {
      return this.json({ ok: false }, 404);
    }
    const x = this.dataPengembalian();
    const ts = strtotime(x.tgl_pengembalian);
    const tglKembali = ts ? date('Y-m-d H:i:s', ts) : date('Y-m-d H:i:s');
    const den = Transaksi.hitungDenda(r, tglKembali, x.kondisi_pengembalian, x.denda_kerusakan);
    const jarak = Math.max(0, x.odometer_akhir - intval(t.odometer_awal));
    const kuota = intval(config('aturan.kuota_km_per_hari', 250)) * Math.max(1, intval(r.durasi_hari));
    return this.json({
      ok: true,
      telat: den.telat_menit > 0 ? '+' + den.telat_menit + ' menit' : 'Tepat waktu',
      telat_badge: den.jam_telat > 0 ? 'Terlambat ' + den.jam_telat + ' jam' : (den.telat_menit > 0 ? 'Dalam toleransi' : 'Tepat waktu'),
      telat_bad: den.jam_telat > 0,
      denda_telat: rupiah(den.denda_keterlambatan),
      denda_rusak: rupiah(den.denda_kerusakan),
      jarak: km(jarak),
      jarak_info: jarak <= kuota ? 'Dalam kuota ' + km(kuota) : 'Melebihi kuota ' + km(kuota) + ' (catatan)',
      total_denda: rupiah(den.total),
    });
  }
}

module.exports = TransaksiController;
