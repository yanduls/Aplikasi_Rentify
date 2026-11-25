'use strict';

const DB = require('../core/database');

/**
 * Class diagram: Kategori
 *  - id_kategori, nama_kategori, jenis_kendaraan, id_admin
 *  + tambahKategori() + ubahKategori() + hapusKategori() + tampilkanKategori()
 */
const JENIS = ['mobil', 'motor'];

async function tampilkanKategori(jenis = null) {
  let sql = `SELECT k.*, a.nama AS nama_admin,
                    (SELECT COUNT(*) FROM kendaraan v WHERE v.id_kategori = k.id_kategori AND v.status_kendaraan <> 'nonaktif') AS jumlah_kendaraan,
                    (SELECT COUNT(DISTINCT v.merek, v.model) FROM kendaraan v WHERE v.id_kategori = k.id_kategori AND v.status_kendaraan <> 'nonaktif') AS jumlah_model
             FROM kategori k LEFT JOIN admin a ON a.id_admin = k.id_admin`;
  const params = [];
  if (jenis !== null && JENIS.includes(jenis)) {
    sql += ' WHERE k.jenis_kendaraan = ?';
    params.push(jenis);
  }
  return DB.all(sql + ' ORDER BY k.jenis_kendaraan, k.nama_kategori', params);
}

async function find(id) {
  return DB.one('SELECT * FROM kategori WHERE id_kategori = ?', [id]);
}

async function tambahKategori(data, idAdmin) {
  return DB.insert('kategori', {
    nama_kategori: data.nama_kategori,
    jenis_kendaraan: data.jenis_kendaraan,
    id_admin: idAdmin,
  });
}

async function ubahKategori(id, data, idAdmin) {
  return (await DB.update('kategori', {
    nama_kategori: data.nama_kategori,
    jenis_kendaraan: data.jenis_kendaraan,
    id_admin: idAdmin,
  }, 'id_kategori = :id', { id })) >= 0;
}

/** Kategori yang masih dipakai kendaraan tidak boleh dihapus. */
async function hapusKategori(id) {
  if (Number(await DB.value('SELECT COUNT(*) FROM kendaraan WHERE id_kategori = ?', [id])) > 0) {
    return false;
  }
  return (await DB.query('DELETE FROM kategori WHERE id_kategori = ?', [id])).affectedRows > 0;
}

async function namaDipakai(nama, kecuali = null) {
  return !!(await DB.value('SELECT 1 FROM kategori WHERE nama_kategori = ? AND id_kategori <> ?', [nama, kecuali ?? 0]));
}

module.exports = { JENIS, tampilkanKategori, find, tambahKategori, ubahKategori, hapusKategori, namaDipakai };
