'use strict';

/**
 * Isi lokasi terakhir kendaraan secara manual (uji coba tanpa GPS tracker sungguhan).
 * Jalankan: node cli/lokasi.js <device_id> <lat> <lng>
 * Contoh  : node cli/lokasi.js RTF-GPS-001 -6.2297465 106.8295210
 */
require('../app/bootstrap');
const DB = require('../app/core/database');
const Kendaraan = require('../app/models/Kendaraan');
const { run } = require('../app/core/context');

const [device, lat, lng] = process.argv.slice(2);
const angka = (v) => v !== undefined && v !== '' && !Number.isNaN(Number(v));

if (!device || !angka(lat) || !angka(lng)) {
  console.error('Pemakaian: node cli/lokasi.js <device_id> <lat> <lng>');
  process.exit(1);
}

run({ cache: {} }, async () => {
  try {
    if (!(await Kendaraan.perbaruiLokasi(device, Number(lat), Number(lng)))) {
      console.error(`Tracker ${device} tidak terdaftar pada kendaraan mana pun.`);
      process.exitCode = 1;
    } else {
      console.log(`Lokasi ${device} diperbarui ke ${lat}, ${lng}.`);
    }
  } catch (err) {
    console.error('Gagal: ' + err.message);
    process.exitCode = 1;
  } finally {
    await DB.tutup();
  }
});
