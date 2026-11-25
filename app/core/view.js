'use strict';

const fs = require('fs');
const crypto = require('crypto');
const path = require('path');
const ejs = require('ejs');
const helpers = require('./helpers');
const Session = require('./session');

const VIEWS = path.join(helpers.BASE_PATH, 'app/views');
const cache = new Map();
const isLocal = helpers.config('app.env') === 'local';

function compile(template) {
  const file = path.join(VIEWS, template + '.ejs');
  let entry = cache.get(file);
  // mode lokal: kompilasi ulang bila berkas view berubah
  const mtime = isLocal && fs.existsSync(file) ? fs.statSync(file).mtimeMs : 0;
  if (!entry || (isLocal && entry.mtime !== mtime)) {
    if (!fs.existsSync(file)) {
      throw new Error('View tidak ditemukan: ' + template);
    }
    entry = { mtime, fn: ejs.compile(fs.readFileSync(file, 'utf8'), { filename: file }) };
    cache.set(file, entry);
  }
  return entry.fn;
}

/** Model yang boleh dipakai langsung di view (fungsi sinkron seperti Kendaraan.tarifHarian). */
const models = {
  get Kendaraan() { return require('../models/Kendaraan'); },
  get Reservasi() { return require('../models/Reservasi'); },
  get Transaksi() { return require('../models/Transaksi'); },
  get Pembayaran() { return require('../models/Pembayaran'); },
  get User() { return require('../models/User'); },
};

/** Render satu template (tanpa layout). Semua fungsi helpers tersedia di dalam template. */
function partial(template, data = {}) {
  return compile(template)({ ...helpers, models, crypto, ...data });
}

/** Data tambahan yang dibutuhkan layout (angka menu), dimuat sebelum render. */
async function dataLayout(layout) {
  if (layout === 'main') {
    const u = helpers.auth_user();
    const User = require('../models/User');
    return { tindakan: u ? await User.perluTindakan(Number(u.id_user)) : 0 };
  }
  if (layout === 'admin') {
    const DB = require('./database');
    const n = await DB.one(
      `SELECT (SELECT COUNT(*) FROM pembayaran WHERE status_pembayaran = 'menunggu_verifikasi') AS bayar,
              (SELECT COUNT(*) FROM \`user\` WHERE status_akun = 'menunggu_verifikasi') AS akun,
              (SELECT COUNT(*) FROM reservasi WHERE (status_reservasi = 'berjalan' AND tanggal_selesai < CURDATE() + INTERVAL 1 DAY)
                                                OR (status_reservasi = 'dikonfirmasi' AND tanggal_mulai < CURDATE() + INTERVAL 1 DAY)) AS serah`
    );
    return { n };
  }
  return {};
}

/** Render template di dalam layout. */
async function render(template, data = {}, layout = 'main') {
  const extra = layout ? await dataLayout(layout) : {};
  const form = Session.consumeFormState();
  data = { ...data };
  data.errors = data.errors ?? form.errors;
  data.flashes = Session.pullFlash();
  const content = partial(template, data);
  const html = layout ? partial('layouts/' + layout, { ...data, ...extra, content }) : content;
  Session.clearOld();
  return html;
}

module.exports = { render, partial };
