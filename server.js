'use strict';

/**
 * Rentify — server web (Node.js + Express).
 * Semua halaman dilayani lewat satu pintu: /index.php?r=<rute> (URL sama seperti versi sebelumnya).
 * Jalankan: npm start  →  http://localhost:8000
 */
const path = require('path');
const { BASE_PATH } = require('./app/bootstrap');
const express = require('express');
const session = require('express-session');
const multer = require('multer');

const FileStore = require('./app/core/file-store');
const Router = require('./app/core/router');
const View = require('./app/core/view');
const Auth = require('./app/core/auth');
const context = require('./app/core/context');
const { HttpException, Redirect } = require('./app/core/errors');
const { config } = require('./app/core/helpers');
const Reservasi = require('./app/models/Reservasi');

const app = express();
const router = new Router();
require('./app/routes')(router);

const isLocal = config('app.env') === 'local';

app.disable('x-powered-by');
app.set('trust proxy', 'loopback');

app.use((req, res, next) => {
  res.set({
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'SAMEORIGIN',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
  });
  next();
});

// Berkas statis (css/js/gambar/foto kendaraan). Hanya folder public/ yang bisa diakses langsung.
app.use(express.static(path.join(BASE_PATH, 'public'), { index: false, dotfiles: 'ignore' }));

app.use(session({
  name: 'rentify_sid',
  secret: String(config('app.key')),
  store: new FileStore(path.join(BASE_PATH, 'storage/sessions')),
  resave: false,
  saveUninitialized: false,
  cookie: { httpOnly: true, sameSite: 'lax', secure: 'auto' },
}));

app.use(express.urlencoded({ extended: true, limit: '2mb' }));
app.use(express.json({ limit: '1mb' }));

// Multer menolak saat batas tercapai; izinkan berkas yang tepat sebesar max_bytes.
const batasUnggah = Number(config('upload.max_bytes', 5242880));
const terimaBerkas = multer({ storage: multer.memoryStorage(), limits: { fileSize: batasUnggah + 1, files: 5 } }).any();
app.use((req, res, next) => {
  terimaBerkas(req, res, (err) => {
    if (err) req.uploadError = err;
    next();
  });
});

function galatDatabase(err) {
  if (!err || typeof err !== 'object') return false;
  if (err.sqlState || err.sqlMessage) return true;
  return ['ECONNREFUSED', 'ENOTFOUND', 'ETIMEDOUT', 'ECONNRESET', 'PROTOCOL_CONNECTION_LOST', 'ER_ACCESS_DENIED_ERROR', 'ER_BAD_DB_ERROR'].includes(err.code);
}

function lokasiGalat(err) {
  const baris = String(err.stack || '').split('\n').find((l) => l.includes(BASE_PATH) && !l.includes('node_modules'));
  const m = baris && /([^\\/]+):(\d+):\d+\)?$/.exec(baris.trim());
  return m ? ` (${m[1]}:${m[2]})` : '';
}

async function tangani(req, res) {
  await context.run({ req, res, cache: {} }, async () => {
    try {
      await Auth.load();
      await Reservasi.kedaluwarsakan();
      const result = await router.dispatch(req);
      if (!res.headersSent) {
        res.send(typeof result === 'string' ? result : '');
      }
    } catch (err) {
      if (err instanceof Redirect) {
        return res.redirect(302, err.location);
      }
      if (err instanceof HttpException) {
        res.status(err.status);
        return res.send(await View.render('errors/http', { status: err.status, message: err.message }, 'polos'));
      }
      if (galatDatabase(err)) {
        console.error('[Rentify] ' + err.message);
        const m = String(err.message || err.code);
        const setup = /Unknown database|ECONNREFUSED|Access denied|doesn't exist|ENOTFOUND|connect ETIMEDOUT/i.test(m)
          || ['ECONNREFUSED', 'ER_BAD_DB_ERROR', 'ER_ACCESS_DENIED_ERROR', 'ER_NO_SUCH_TABLE'].includes(err.code);
        res.status(500);
        return res.send(View.partial('errors/database', { setup, detail: isLocal ? m : null }));
      }
      console.error('[Rentify]', err);
      res.status(500);
      try {
        return res.send(await View.render('errors/http', {
          status: 500,
          message: isLocal ? err.message + lokasiGalat(err) : 'Terjadi kesalahan pada server.',
        }, 'polos'));
      } catch (e) {
        return res.send('Terjadi kesalahan pada server.');
      }
    }
  });
}

// Semua alamat selain berkas statis masuk ke router (?r=...), seperti front controller index.php.
app.all('*', (req, res) => {
  tangani(req, res).catch((err) => {
    console.error('[Rentify]', err);
    if (!res.headersSent) res.status(500).send('Terjadi kesalahan pada server.');
  });
});

const port = Number(process.env.PORT || config('app.port', 8000));
app.listen(port, () => {
  console.log(`Rentify berjalan di http://localhost:${port}  (tekan Ctrl+C untuk berhenti)`);
});
