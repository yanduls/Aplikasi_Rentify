'use strict';

const Controller = require('../../core/controller');
const Auth = require('../../core/auth');
const Validator = require('../../core/validator');
const Kategori = require('../../models/Kategori');
const { input, flash, redirect, intval } = require('../../core/helpers');

class KategoriController extends Controller {
  async index() {
    const edit = input('edit') ? await Kategori.find(intval(input('edit'))) : null;
    return this.view('admin/kategori', {
      title: 'Kategori Kendaraan',
      crumb: 'Kategori Kendaraan',
      rows: await Kategori.tampilkanKategori(),
      edit,
    }, 'admin');
  }

  /** tambahKategori() / ubahKategori() */
  async simpan() {
    const id = this.intParam('id_kategori') || null;
    const v = new Validator(this.post).required('nama_kategori', 'Nama kategori').max('nama_kategori', 80, 'Nama kategori')
      .required('jenis_kendaraan', 'Jenis kendaraan').in('jenis_kendaraan', Kategori.JENIS, 'Jenis kendaraan');
    v.custom(!(await Kategori.namaDipakai(v.value('nama_kategori'), id)), 'nama_kategori', 'Nama kategori sudah ada.');
    if (v.fails()) {
      this.backWithErrors(v.errors(), 'admin/kategori', { edit: id });
    }
    const data = { nama_kategori: v.value('nama_kategori'), jenis_kendaraan: v.value('jenis_kendaraan') };
    if (id) {
      await Kategori.ubahKategori(id, data, Number(Auth.adminId()));
      flash('success', 'Kategori diperbarui.');
    } else {
      await Kategori.tambahKategori(data, Number(Auth.adminId()));
      flash('success', 'Kategori "' + data.nama_kategori + '" ditambahkan.');
    }
    redirect('admin/kategori');
  }

  /** hapusKategori() */
  async hapus() {
    if (await Kategori.hapusKategori(this.intParam('id'))) {
      flash('success', 'Kategori dihapus.');
    } else {
      flash('error', 'Kategori masih dipakai kendaraan sehingga tidak bisa dihapus. Pindahkan kendaraannya terlebih dahulu.');
    }
    redirect('admin/kategori');
  }
}

module.exports = KategoriController;
