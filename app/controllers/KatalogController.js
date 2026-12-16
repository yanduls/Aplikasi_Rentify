'use strict';

const Controller = require('../core/controller');
const Auth = require('../core/auth');
const Kategori = require('../models/Kategori');
const Kendaraan = require('../models/Kendaraan');
const Reservasi = require('../models/Reservasi');
const User = require('../models/User');
const { input, date, strtotime, nama_kendaraan, durasi, rupiah, intval } = require('../core/helpers');

/** Normalisasi input datetime-local -> 'Y-m-d H:i:00' atau null. */
function waktu(v) {
  const t = v ? strtotime(v) : false;
  return t ? date('Y-m-d H:i:00', t) : null;
}

/** Nilai query yang boleh berupa array (mis. kategori[]=1&kategori[]=2). */
function daftarNilai(v) {
  if (v === undefined || v === null) return [];
  if (Array.isArray(v)) return v;
  if (typeof v === 'object') return Object.values(v);
  return [v];
}

class KatalogController extends Controller {
  async index() {
    const mulai = waktu(input('mulai'));
    let selesai = waktu(input('selesai'));
    let errorPeriode = null;
    if (mulai && selesai && strtotime(selesai) <= strtotime(mulai)) {
      errorPeriode = 'Waktu selesai harus setelah waktu mulai.';
      selesai = null;
    }
    const f = {
      jenis: input('jenis', ''),
      kategori: daftarNilai(this.req.query.kategori),
      transmisi: input('transmisi', ''),
      bbm: input('bbm', ''),
      kursi: input('kursi', ''),
      q: Array.from(String(input('q', ''))).slice(0, 60).join(''),
      tersedia: input('tersedia') === '1',
      urut: input('urut', 'populer'),
      mulai,
      selesai: mulai ? selesai : null,
    };
    const page = Math.max(1, intval(input('hal', 1)));
    const [rows, total] = await Kendaraan.katalog(f, page, 9);

    return this.view('katalog/index', {
      title: 'Katalog Kendaraan',
      f,
      rows,
      total,
      page,
      pages: Math.max(1, Math.ceil(total / 9)),
      kategori: await Kategori.tampilkanKategori(),
      errorPeriode,
    });
  }

  async show() {
    const v = await Kendaraan.find(this.intParam('id'));
    if (!v || v.status_kendaraan === 'nonaktif') {
      this.notFound('Kendaraan tidak ditemukan.');
    }
    const mulai = waktu(input('mulai')) ?? date('Y-m-d 09:00:00', strtotime('+1 day'));
    const selesai = waktu(input('selesai')) ?? date('Y-m-d H:i:s', strtotime(mulai) + 3600 * 24);

    const serupa = (await Kendaraan.katalog({ kategori: [v.id_kategori] }, 1, 4))[0]
      .filter((x) => Number(x.id_kendaraan) !== Number(v.id_kendaraan));
    const u = Auth.user();
    return this.view('katalog/show', {
      title: nama_kendaraan(v),
      v,
      mulai,
      selesai,
      biaya: Reservasi.hitungBiayaSewa(v, mulai, selesai),
      jadwal: await Kendaraan.jadwalTerpakai(Number(v.id_kendaraan)),
      unit: await Kendaraan.jumlahUnitTersedia(Number(v.id_kendaraan), mulai, selesai),
      serupa,
      alasan: u ? User.syaratSewa(u, v) : null,
    });
  }

  /** API ringan untuk simulasi harga & ketersediaan (dipanggil app.js). */
  async harga() {
    const v = await Kendaraan.find(this.intParam('id'));
    if (!v) {
      return this.json({ ok: false, error: 'Kendaraan tidak ditemukan.' }, 404);
    }
    const mulai = waktu(input('mulai'));
    const selesai = waktu(input('selesai'));
    const b = Reservasi.hitungBiayaSewa(v, String(mulai ?? ''), String(selesai ?? ''));
    const unit = b.ok ? await Kendaraan.jumlahUnitTersedia(Number(v.id_kendaraan), mulai, selesai) : null;
    const tersedia = unit ? unit.tersedia > 0 : null;
    const u = Auth.user();
    const alasan = u && b.ok ? User.syaratSewa(u, v, selesai) : null;
    const adaJam = b.jam !== undefined;
    let rincian = '';
    if (adaJam) {
      rincian = (b.hari_penuh ? b.hari_penuh + ' × paket 24 jam ' + rupiah(b.paket_harian) : '')
        + (b.hari_penuh && b.sisa_jam ? ' + ' : '')
        + (b.sisa_jam ? b.sisa_jam + ' jam × ' + rupiah(b.tarif) + (b.sisa_jam * b.tarif > b.paket_harian ? ' (maks. 1 paket)' : '') : '');
    }
    return this.json({
      ok: b.ok,
      error: b.error,
      tersedia,
      unit_tersedia: unit ? unit.tersedia : null,
      unit_total: unit ? unit.total : null,
      alasan,
      durasi: adaJam ? b.jam + ' Jam (' + durasi(b.jam) + ')' : '—',
      rincian,
      subtotal: b.subtotal !== undefined ? rupiah(b.subtotal) : '—',
      diskon: b.diskon ? '-' + rupiah(b.diskon) : null,
      diskon_label: b.diskon ? 'Diskon Long-Trip (' + b.diskon_persen + '%)' : null,
      biaya_sewa: b.biaya_sewa !== undefined ? rupiah(b.biaya_sewa) : '—',
      total: b.total !== undefined ? rupiah(b.total) : '—',
    });
  }
}

KatalogController.waktu = waktu;

module.exports = KatalogController;
