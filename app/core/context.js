'use strict';

const { AsyncLocalStorage } = require('async_hooks');

/**
 * Konteks per permintaan (pengganti $_GET, $_POST, $_SESSION milik PHP).
 * Berisi req, res, cache Auth, dan koneksi transaksi database bila sedang berjalan.
 */
const storage = new AsyncLocalStorage();

function ctx() {
  return storage.getStore() || null;
}

function run(store, fn) {
  return storage.run(store, fn);
}

/** Sesi aktif. Selalu dibaca dari req karena objeknya berganti saat sesi diregenerasi. */
function session() {
  const c = ctx();
  return c && c.req ? c.req.session : null;
}

module.exports = { ctx, run, session };
