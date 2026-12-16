'use strict';

const Controller = require('../../core/controller');
const Auth = require('../../core/auth');
const Upload = require('../../core/upload');
const Validator = require('../../core/validator');
const Admin = require('../../models/Admin');
const Kategori = require('../../models/Kategori');
const Kendaraan = require('../../models/Kendaraan');
const { input, flash, redirect, date, strtotime, intval, nama_kendaraan, status_label } = require('../../core/helpers');

/** Admin.kelolaKendaraan() */
class KendaraanController extends Controller {
  async index() {
    const f = { status: input('status', ''), kategori: intval(input('kategori', 0)), q: Array.from(String(input('q', ''))).slice(0, 60).join('') };
    return this.view('admin/kendaraan/index', {
      title: 'Kendaraan',
      crumb: 'Manajemen Armada',
      f,
      rows: await Admin.kelolaKendaraan(f),
      kategori: await Kategori.tampilkanKategori(),
    }, 'admin');
  }

  async form() {
    const v = input('id') ? await Kendaraan.find(intval(input('id'))) : null;
    if (input('id') && !v) {
      this.notFound('Kendaraan tidak ditemukan.');
    }
    return this.view('admin/kendaraan/form', {
      title: v ? 'Ubah ' + nama_kendaraan(v) : 'Tambah Kendaraan',
      crumb: 'Manajemen Armada',
      v,
      kategori: await Kategori.tampilkanKategori(),
    }, 'admin');
  }

  /** tambahKendaraan() / ubahKendaraan() */
  async simpan() {
    const id = this.intParam('id_kendaraan') || null;
    const inp = { ...this.post };
    inp.plat_nomor = String(inp.plat_nomor ?? '').trim().replace(/\s+/g, ' ').toUpperCase();
    const v = new Validator(inp)
      .required('id_kategori', 'Kategori').required('merek', 'Merek').max('merek', 60, 'Merek')
      .required('model', 'Model').max('model', 80, 'Model')
      .required('tahun', 'Tahun').numeric('tahun', 'Tahun', 1990)
      .required('plat_nomor', 'Plat nomor').max('plat_nomor', 15, 'Plat nomor')
      .required('transmisi', 'Transmisi').in('transmisi', Kendaraan.TRANSMISI, 'Transmisi')
      .required('bahan_bakar', 'Bahan bakar').in('bahan_bakar', Kendaraan.BAHAN_BAKAR, 'Bahan bakar')
      .required('kapasitas_penumpang', 'Kapasitas').numeric('kapasitas_penumpang', 'Kapasitas', 1)
      .required('pajak_tahunan', 'Jatuh tempo pajak').date('pajak_tahunan', 'Jatuh tempo pajak')
      .required('masaBerlaku_stnk', 'Masa berlaku STNK').date('masaBerlaku_stnk', 'Masa berlaku STNK')
      .required('hargaSewa_perJam', 'Harga sewa per jam').numeric('hargaSewa_perJam', 'Harga sewa per jam', 1000)
      .required('durasi_min', 'Durasi minimal').numeric('durasi_min', 'Durasi minimal', 1)
      .required('durasi_max', 'Durasi maksimal').numeric('durasi_max', 'Durasi maksimal', 1)
      .max('deskripsi', 1000, 'Deskripsi')
      .max('gps_device_id', 40, 'ID GPS tracker');
    const gpsDeviceId = v.value('gps_device_id');
    if (!id) {
      v.required('deskripsi', 'Deskripsi').required('gps_device_id', 'ID GPS tracker');
      v.custom(this.req.uploadError || Upload.ada('foto_kendaraan'), 'foto_kendaraan', 'Unggah foto kendaraan.');
    }
    v.custom(intval(v.value('tahun')) <= intval(date('Y')) + 1, 'tahun', 'Tahun tidak valid.');
    v.custom(intval(v.value('durasi_max')) >= intval(v.value('durasi_min')), 'durasi_max', 'Durasi maksimal harus ≥ durasi minimal.');
    v.custom((await Kategori.find(intval(v.value('id_kategori')))) !== null, 'id_kategori', 'Kategori tidak valid.');
    v.custom(!(await Kendaraan.platDipakai(inp.plat_nomor, id)), 'plat_nomor', 'Plat nomor sudah terdaftar.');
    v.custom(gpsDeviceId === '' || !(await Kendaraan.gpsDipakai(gpsDeviceId, id)), 'gps_device_id', 'ID GPS tracker sudah dipakai kendaraan lain.');
    if (v.fails()) {
      this.backWithErrors(v.errors(), 'admin/kendaraan/form', { id });
    }
    const [foto, err] = Upload.store('foto_kendaraan', 'kendaraan', false, true);
    if (err || (!id && !foto)) {
      this.backWithErrors({ foto_kendaraan: err || 'Unggah foto kendaraan.' }, 'admin/kendaraan/form', { id });
    }
    const data = {
      id_kategori: intval(v.value('id_kategori')),
      merek: v.value('merek'),
      model: v.value('model'),
      tahun: intval(v.value('tahun')),
      plat_nomor: inp.plat_nomor,
      transmisi: v.value('transmisi'),
      bahan_bakar: v.value('bahan_bakar'),
      kapasitas_penumpang: intval(v.value('kapasitas_penumpang')),
      deskripsi: v.value('deskripsi'),
      pajak_tahunan: date('Y-m-d', strtotime(v.value('pajak_tahunan'))),
      masaBerlaku_stnk: date('Y-m-d', strtotime(v.value('masaBerlaku_stnk'))),
      hargaSewa_perJam: Number(v.value('hargaSewa_perJam')),
      durasi_min: intval(v.value('durasi_min')),
      durasi_max: intval(v.value('durasi_max')),
      gps_device_id: gpsDeviceId || null,
    };
    if (foto) {
      data.foto_kendaraan = foto;
    }
    if (id) {
      const lama = await Kendaraan.find(id);
      await Kendaraan.ubahKendaraan(id, data, Number(Auth.adminId()));
      if (foto) {
        Upload.deletePublic(lama ? lama.foto_kendaraan : null);
      }
      flash('success', 'Data ' + data.merek + ' ' + data.model + ' diperbarui.');
    } else {
      try {
        await Kendaraan.tambahKendaraan(data, Number(Auth.adminId()));
      } catch (err) {
        Upload.deletePublic(foto);
        throw err;
      }
      flash('success', data.merek + ' ' + data.model + ' ditambahkan ke armada.');
    }
    redirect('admin/kendaraan');
  }

  /** ubahStatus(status) */
  async status() {
    const v = await Kendaraan.find(this.intParam('id'));
    const status = String(input('status', ''));
    if (!v || !['tersedia', 'perawatan', 'nonaktif'].includes(status)) {
      this.notFound();
    }
    if (v.status_kendaraan === 'disewa') {
      flash('error', 'Unit sedang disewa. Catat pengembaliannya terlebih dahulu.');
    } else {
      await Kendaraan.ubahStatus(Number(v.id_kendaraan), status);
      flash('success', nama_kendaraan(v) + ' kini berstatus ' + status_label(status) + '.');
    }
    redirect('admin/kendaraan');
  }

  /** hapusKendaraan() */
  async hapus() {
    const v = await Kendaraan.find(this.intParam('id'));
    if (!v) {
      this.notFound();
    }
    if (await Kendaraan.hapusKendaraan(Number(v.id_kendaraan))) {
      Upload.deletePublic(v.foto_kendaraan);
      flash('success', nama_kendaraan(v) + ' dihapus dari armada.');
    } else {
      flash('error', nama_kendaraan(v) + ' punya riwayat reservasi sehingga tidak dihapus agar data transaksi tetap utuh. Ubah statusnya menjadi Nonaktif.');
    }
    redirect('admin/kendaraan');
  }
}

module.exports = KendaraanController;
