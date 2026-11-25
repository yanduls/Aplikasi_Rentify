'use strict';

const fs = require('fs');
const path = require('path');
const Controller = require('../core/controller');
const Auth = require('../core/auth');
const DB = require('../core/database');
const Upload = require('../core/upload');

/** Melayani dokumen privat (foto KTP, foto SIM, bukti bayar) hanya untuk pemiliknya dan admin. */
class BerkasController extends Controller {
  async show() {
    const rel = String(this.req.query.f ?? '');
    const abs = Upload.privatePath(rel);
    if (!abs) {
      this.notFound('Berkas tidak ditemukan.');
    }
    if (!Auth.admin()) {
      const uid = Auth.id();
      const milik = uid && (
        (await DB.value('SELECT 1 FROM `user` WHERE id_user = ? AND (foto_ktp = ? OR foto_sim = ?)', [uid, rel, rel]))
        || (await DB.value('SELECT 1 FROM pembayaran p JOIN reservasi r ON r.id_reservasi = p.id_reservasi WHERE r.id_user = ? AND p.bukti_pembayaran = ?', [uid, rel]))
      );
      if (!milik) {
        this.notFound('Berkas tidak ditemukan.');
      }
    }
    const isi = fs.readFileSync(abs);
    const mime = Upload.mimeDari(isi) || 'application/octet-stream';
    this.res.set({
      'Content-Type': mime,
      'Content-Length': String(isi.length),
      'Content-Disposition': 'inline; filename="' + path.basename(abs) + '"',
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'private, max-age=600',
    });
    this.res.end(isi);
  }
}

module.exports = BerkasController;
