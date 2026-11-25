'use strict';

/**
 * Tandai reservasi yang melewati batas pembayaran sebagai kedaluwarsa.
 * (Aplikasi juga melakukannya otomatis setiap ada permintaan halaman.)
 * Jalankan: npm run kedaluwarsa   atau   node cli/kedaluwarsa.js
 */
require('../app/bootstrap');
const DB = require('../app/core/database');
const Reservasi = require('../app/models/Reservasi');
const { run } = require('../app/core/context');

run({ cache: {} }, async () => {
  try {
    const n = await Reservasi.kedaluwarsakan();
    console.log(`Selesai. ${n} reservasi ditandai kedaluwarsa.`);
  } catch (err) {
    console.error('Gagal: ' + err.message);
    process.exitCode = 1;
  } finally {
    await DB.tutup();
  }
});
