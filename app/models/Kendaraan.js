'use strict';

const DB = require('../core/database');
const { config, date, time, intval } = require('../core/helpers');

/**
 * Class diagram: Kendaraan
 *  - id_kendaraan, id_kategori, merk, model, tahun, plat_nomor, transmisi, bahan_bakar,
 *    kapasitas_penumpang, foto_kendaraan, deskripsi, pajak_tahunan, masaBerlaku_stnk,
 *    hargaSewa_perJam, durasi_min, durasi_maks, status_kendaraan, id_admin
 *  + cekKetersediaan(mulai, selesai) + tambahKendaraan() + ubahKendaraan()
 *  + hapusKendaraan() + ubahStatus(status)
 */
const STATUS = ['tersedia', 'disewa', 'perawatan', 'nonaktif'];
const TRANSMISI = ['automatic', 'manual'];
const BAHAN_BAKAR = ['bensin', 'diesel', 'listrik', 'hybrid'];

/** Status reservasi yang "mengunci" jadwal kendaraan. */
const AKTIF = "('menunggu_pembayaran','menunggu_verifikasi','dikonfirmasi','berjalan')";

const SELECT = 'SELECT v.*, k.nama_kategori, k.jenis_kendaraan FROM kendaraan v JOIN kategori k ON k.id_kategori = v.id_kategori';

async function find(id) {
  return DB.one(SELECT + ' WHERE v.id_kendaraan = ?', [id]);
}

/** Potongan SQL: reservasi aktif yang bentrok dengan periode [:m, :s). */
function bentrokSql(alias, pMulai, pSelesai) {
  return `SELECT 1 FROM reservasi r WHERE r.id_kendaraan = ${alias}.id_kendaraan
          AND r.status_reservasi IN ${AKTIF}
          AND NOT (r.status_reservasi = 'menunggu_pembayaran' AND r.batas_pembayaran <= NOW())
          AND r.tanggal_mulai < ${pSelesai}
          AND (CASE WHEN r.status_reservasi = 'berjalan' THEN GREATEST(r.tanggal_selesai, NOW()) ELSE r.tanggal_selesai END) > ${pMulai}`;
}

/**
 * Cek apakah kendaraan bisa disewa pada periode tertentu:
 * status kendaraan bukan perawatan/nonaktif dan tidak ada reservasi aktif yang bentrok.
 */
async function cekKetersediaan(id, mulai, selesai, kecualiReservasi = null) {
  const v = await DB.one('SELECT status_kendaraan FROM kendaraan WHERE id_kendaraan = ?', [id]);
  if (!v || ['perawatan', 'nonaktif'].includes(v.status_kendaraan)) {
    return false;
  }
  let sql = 'SELECT COUNT(*) FROM kendaraan v WHERE v.id_kendaraan = :id AND EXISTS (' + bentrokSql('v', ':m', ':s');
  const params = { id, m: mulai, s: selesai };
  if (kecualiReservasi) {
    sql += ' AND r.id_reservasi <> :kec';
    params.kec = kecualiReservasi;
  }
  return Number(await DB.value(sql + ')', params)) === 0;
}

/**
 * Katalog untuk penyewa.
 * @returns {Promise<[Array, number]>}
 */
async function katalog(f, page = 1, perPage = 9) {
  const Kategori = require('./Kategori');
  const where = ["v.status_kendaraan <> 'nonaktif'"];
  const params = {};

  if (Kategori.JENIS.includes(f.jenis || '')) {
    where.push('k.jenis_kendaraan = :jenis');
    params.jenis = f.jenis;
  }
  const kat = (f.kategori || []).map(intval).filter(Boolean);
  if (kat.length) {
    const ph = [];
    kat.forEach((id, i) => {
      ph.push(':kat' + i);
      params['kat' + i] = id;
    });
    where.push('v.id_kategori IN (' + ph.join(',') + ')');
  }
  if (f.harga_max && intval(f.harga_max) > 0) {
    where.push('v.hargaSewa_perJam <= :hmax');
    params.hmax = intval(f.harga_max);
  }
  if (TRANSMISI.includes(f.transmisi || '')) {
    where.push('v.transmisi = :tr');
    params.tr = f.transmisi;
  }
  if (BAHAN_BAKAR.includes(f.bbm || '')) {
    where.push('v.bahan_bakar = :bbm');
    params.bbm = f.bbm;
  }
  switch (f.kursi || '') {
    case '2': where.push('v.kapasitas_penumpang <= 2'); break;
    case '5': where.push('v.kapasitas_penumpang BETWEEN 3 AND 5'); break;
    case '7': where.push('v.kapasitas_penumpang >= 6'); break;
  }
  if ((f.q ?? '') !== '') {
    where.push('(CONCAT(v.merek, " ", v.model) LIKE :q1 OR v.plat_nomor LIKE :q2 OR k.nama_kategori LIKE :q3)');
    const like = '%' + f.q + '%';
    Object.assign(params, { q1: like, q2: like, q3: like });
  }

  // Ketersediaan pada periode yang dicari (atau "sekarang" bila hanya mencentang Tersedia Sekarang)
  const periode = !!(f.mulai && f.selesai);
  const am = periode ? f.mulai : date('Y-m-d H:i:s');
  const as = periode ? f.selesai : date('Y-m-d H:i:s', time() + 3600);
  const tersediaExpr = (pm, ps) => "(v.status_kendaraan IN ('tersedia','disewa') AND NOT EXISTS (" + bentrokSql('v', pm, ps) + '))';
  if (f.tersedia || periode) {
    where.push(tersediaExpr(':am2', ':as2'));
    params.am2 = am;
    params.as2 = as;
  }

  const order = {
    harga_asc: 'v.hargaSewa_perJam ASC',
    harga_desc: 'v.hargaSewa_perJam DESC',
    terbaru: 'v.tahun DESC, v.id_kendaraan DESC',
  }[f.urut || 'populer'] || 'g.jumlah_sewa DESC, v.id_kendaraan ASC';

  // Satu kartu per model: unit-unit dengan merek & model sama digabung, lalu dihitung unit yang tersedia.
  const dari = ' FROM kendaraan v JOIN kategori k ON k.id_kategori = v.id_kategori WHERE ' + where.join(' AND ');
  const total = Number(await DB.value('SELECT COUNT(*) FROM (SELECT 1' + dari + ' GROUP BY v.merek, v.model) t', params));

  const grup = `SELECT v.merek, v.model, COUNT(*) AS jumlah_unit,
                       SUM(${tersediaExpr(':am', ':as')}) AS unit_tersedia,
                       COALESCE(MIN(CASE WHEN ${tersediaExpr(':am3', ':as3')} THEN v.id_kendaraan END), MIN(v.id_kendaraan)) AS rep_id,
                       SUM((SELECT COUNT(*) FROM reservasi rr WHERE rr.id_kendaraan = v.id_kendaraan AND rr.status_reservasi IN ('selesai','berjalan','dikonfirmasi'))) AS jumlah_sewa`
    + dari + ' GROUP BY v.merek, v.model';

  page = Math.max(1, page);
  const offset = (page - 1) * perPage;
  const rows = await DB.all(
    `SELECT v.*, k.nama_kategori, k.jenis_kendaraan, g.jumlah_unit, g.unit_tersedia, (g.unit_tersedia > 0) AS tersedia_periode, g.jumlah_sewa
     FROM (${grup}) g
     JOIN kendaraan v ON v.id_kendaraan = g.rep_id
     JOIN kategori k ON k.id_kategori = v.id_kategori
     ORDER BY ${order} LIMIT ${Number(perPage)} OFFSET ${Number(offset)}`,
    { ...params, am, as, am3: am, as3: as }
  );
  return [rows, total];
}

/**
 * Pilih satu unit dari model yang sama dengan unit id yang bebas pada periode itu.
 * Unit id diutamakan; mengembalikan null bila semua unit model tersebut terpakai.
 */
async function pilihUnit(id, mulai, selesai) {
  const v = await DB.one('SELECT merek, model FROM kendaraan WHERE id_kendaraan = ?', [id]);
  if (!v) {
    return null;
  }
  const ids = await DB.all(
    `SELECT v.id_kendaraan FROM kendaraan v
     WHERE v.merek = :merek AND v.model = :model AND v.status_kendaraan IN ('tersedia','disewa')
     ORDER BY (v.id_kendaraan = :id) DESC, v.id_kendaraan`,
    { merek: v.merek, model: v.model, id }
  );
  for (const row of ids) {
    if (await cekKetersediaan(Number(row.id_kendaraan), mulai, selesai)) {
      return Number(row.id_kendaraan);
    }
  }
  return null;
}

/** Jumlah unit satu model (merek & model sama) yang bisa disewa pada periode tertentu. */
async function jumlahUnitTersedia(id, mulai, selesai) {
  const v = await DB.one('SELECT merek, model FROM kendaraan WHERE id_kendaraan = ?', [id]);
  let total = 0;
  let bebas = 0;
  if (v) {
    const rows = await DB.all("SELECT id_kendaraan, status_kendaraan FROM kendaraan WHERE merek = ? AND model = ? AND status_kendaraan <> 'nonaktif'", [v.merek, v.model]);
    for (const row of rows) {
      total++;
      if (await cekKetersediaan(Number(row.id_kendaraan), mulai, selesai)) {
        bebas++;
      }
    }
  }
  return { total, tersedia: bebas };
}

/** Armada paling sering disewa (beranda). */
async function populer(limit = 3) {
  return DB.all(
    SELECT + ` WHERE v.status_kendaraan IN ('tersedia','disewa')
     ORDER BY (SELECT COUNT(*) FROM reservasi r WHERE r.id_kendaraan = v.id_kendaraan AND r.status_reservasi IN ('selesai','berjalan')) DESC, v.id_kendaraan
     LIMIT ${intval(limit)}`
  );
}

/** Jadwal yang sudah terpakai (ditampilkan di halaman detail). */
async function jadwalTerpakai(id) {
  return DB.all(
    `SELECT tanggal_mulai, tanggal_selesai, status_reservasi FROM reservasi
     WHERE id_kendaraan = ? AND status_reservasi IN ${AKTIF}
       AND NOT (status_reservasi = 'menunggu_pembayaran' AND batas_pembayaran <= NOW())
       AND tanggal_selesai >= NOW() ORDER BY tanggal_mulai LIMIT 6`,
    [id]
  );
}

async function odometerTerakhir(id) {
  const v = await DB.value(
    `SELECT COALESCE(t.odometer_akhir, t.odometer_awal) FROM transaksi t JOIN reservasi r ON r.id_reservasi = t.id_reservasi
     WHERE r.id_kendaraan = ? ORDER BY t.tgl_pengambilan DESC LIMIT 1`,
    [id]
  );
  return v === null ? null : intval(v);
}

async function tambahKendaraan(data, idAdmin) {
  data = { ...data, id_admin: idAdmin };
  data.status_kendaraan = data.status_kendaraan ?? 'tersedia';
  return DB.insert('kendaraan', data);
}

async function ubahKendaraan(id, data, idAdmin) {
  return (await DB.update('kendaraan', { ...data, id_admin: idAdmin }, 'id_kendaraan = :id', { id })) >= 0;
}

/** Kendaraan yang punya riwayat reservasi tidak dihapus (riwayat transaksi harus utuh) — nonaktifkan saja. */
async function hapusKendaraan(id) {
  if (Number(await DB.value('SELECT COUNT(*) FROM reservasi WHERE id_kendaraan = ?', [id])) > 0) {
    return false;
  }
  return (await DB.query('DELETE FROM kendaraan WHERE id_kendaraan = ?', [id])).affectedRows > 0;
}

async function ubahStatus(id, status) {
  if (!STATUS.includes(status)) {
    return false;
  }
  return (await DB.update('kendaraan', { status_kendaraan: status }, 'id_kendaraan = :id', { id })) >= 0;
}

async function platDipakai(plat, kecuali = null) {
  return !!(await DB.value('SELECT 1 FROM kendaraan WHERE plat_nomor = ? AND id_kendaraan <> ?', [plat, kecuali ?? 0]));
}

/** Tarif paket 24 jam yang ditampilkan di kartu katalog. */
function tarifHarian(v) {
  return Number(v.hargaSewa_perJam) * intval(config('aturan.paket_harian_kali', 8));
}

/** Tanggal legalitas terdekat (pajak atau STNK). */
function legalitasSampai(v) {
  return String(v.pajak_tahunan) < String(v.masaBerlaku_stnk) ? v.pajak_tahunan : v.masaBerlaku_stnk;
}

async function gpsDipakai(device, kecuali = null) {
  return !!(await DB.value('SELECT 1 FROM kendaraan WHERE gps_device_id = ? AND id_kendaraan <> ?', [device, kecuali ?? 0]));
}

/** Kendaraan yang sedang disewa (reservasi berjalan) beserta lokasi terakhir dari GPS tracker. */
async function lokasiDisewa() {
  return DB.all(
    `SELECT v.id_kendaraan, v.merek, v.model, v.plat_nomor, v.foto_kendaraan, v.gps_device_id,
            v.lokasi_lat, v.lokasi_lng, v.lokasi_diperbarui, k.jenis_kendaraan,
            r.id_reservasi, r.kode_reservasi, r.tanggal_mulai, r.tanggal_selesai, u.nama_lengkap, u.no_telepon
     FROM reservasi r
     JOIN kendaraan v ON v.id_kendaraan = r.id_kendaraan
     JOIN kategori k ON k.id_kategori = v.id_kategori
     JOIN \`user\` u ON u.id_user = r.id_user
     WHERE r.status_reservasi = 'berjalan'
     ORDER BY v.lokasi_diperbarui IS NULL, v.lokasi_diperbarui DESC`
  );
}

/** Simpan titik terakhir yang dikirim GPS tracker. Mengembalikan false bila ID tracker tidak terdaftar. */
async function perbaruiLokasi(device, lat, lng, waktu = null) {
  const id = await DB.value('SELECT id_kendaraan FROM kendaraan WHERE gps_device_id = ?', [device]);
  if (id === null) {
    return false;
  }
  await DB.update('kendaraan', {
    lokasi_lat: lat,
    lokasi_lng: lng,
    lokasi_diperbarui: waktu ?? date('Y-m-d H:i:s'),
  }, 'id_kendaraan = :id', { id: Number(id) });
  return true;
}

module.exports = {
  STATUS, TRANSMISI, BAHAN_BAKAR,
  find, cekKetersediaan, katalog, pilihUnit, jumlahUnitTersedia, populer, jadwalTerpakai, odometerTerakhir,
  tambahKendaraan, ubahKendaraan, hapusKendaraan, ubahStatus, platDipakai, tarifHarian, legalitasSampai,
  gpsDipakai, lokasiDisewa, perbaruiLokasi,
};
