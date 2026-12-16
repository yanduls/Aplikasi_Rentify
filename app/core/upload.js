'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { BASE_PATH, config, is_file } = require('./helpers');
const { ctx } = require('./context');

/**
 * Penyimpanan unggahan dengan validasi isi berkas (bukan sekadar ekstensi).
 * - Berkas privat (foto KTP, foto SIM, bukti pembayaran) disimpan di storage/
 *   dan hanya bisa dibuka lewat rute ?r=berkas oleh pemilik atau admin.
 * - Foto kendaraan disimpan di public/uploads/kendaraan.
 */
const TYPES = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'application/pdf': 'pdf',
};

/** Kenali jenis berkas dari byte awalnya (padanan finfo). */
function mimeDari(buf) {
  if (!buf || buf.length < 4) return '';
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return 'image/png';
  if (buf.length >= 12 && buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') return 'image/webp';
  if (buf.toString('ascii', 0, 4) === '%PDF') return 'application/pdf';
  if (buf.toString('ascii', 0, 5).trim().startsWith('<svg') || buf.toString('ascii', 0, 5) === '<?xml') return 'image/svg+xml';
  return '';
}

function maxMb() {
  return String(Math.round(Number(config('upload.max_bytes', 5242880)) / 1048576));
}

function berkasDiunggah(field) {
  const req = ctx().req;
  return (req.files || []).find((f) => f.fieldname === field) || null;
}

/** @returns {[string|null, string|null]} [path relatif, pesan error] */
function store(field, folder, isPrivate = true, imagesOnly = false) {
  const req = ctx().req;
  if (req.uploadError) {
    return [null, 'Berkas gagal diunggah. Gunakan berkas maksimal ' + maxMb() + ' MB.'];
  }
  const f = berkasDiunggah(field);
  if (!f || f.size === 0) {
    return [null, null];
  }
  if (f.size > Number(config('upload.max_bytes', 5242880))) {
    return [null, 'Ukuran berkas melebihi ' + maxMb() + ' MB.'];
  }
  const mime = mimeDari(f.buffer);
  const allowed = { ...TYPES };
  if (imagesOnly) delete allowed['application/pdf'];
  const pesanFormat = imagesOnly ? 'Format gambar harus JPG, PNG, atau WEBP.' : 'Format berkas harus JPG, PNG, WEBP, atau PDF.';
  // Ekstensi nama berkas juga harus sesuai (menolak .sql, .docx, .exe, .md, dll.).
  const ext = path.extname(String(f.originalname || '')).slice(1).toLowerCase();
  const extOk = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', pdf: 'application/pdf' };
  if (!allowed[mime] || extOk[ext] !== mime) {
    return [null, pesanFormat];
  }
  const rel = 'uploads/' + folder.replace(/^\/+|\/+$/g, '') + '/' + crypto.randomBytes(12).toString('hex') + '.' + allowed[mime];
  const abs = path.join(BASE_PATH, isPrivate ? 'storage' : 'public', rel);
  try {
    fs.mkdirSync(path.dirname(abs), { recursive: true });
    fs.writeFileSync(abs, f.buffer);
  } catch (err) {
    return [null, 'Berkas tidak dapat disimpan. Periksa izin folder storage/ dan public/uploads/.'];
  }
  return [rel, null];
}

/** Apakah kolom unggahan ini diisi (padanan !empty($_FILES[x]['name'])). */
function ada(field) {
  const f = berkasDiunggah(field);
  return !!(f && f.originalname);
}

function privatePath(rel) {
  rel = String(rel).replace(/\\/g, '/').replace(/^\/+/, '');
  if (!/^uploads\/(dokumen|pembayaran)\/[a-z0-9._-]+$/i.test(rel)) {
    return null;
  }
  const abs = path.join(BASE_PATH, 'storage', rel);
  return is_file(abs) ? abs : null;
}

/** Hanya foto unggahan admin (langsung di uploads/kendaraan/) yang dihapus; foto demo di mobil/ dan motor/ aman. */
function deletePublic(rel) {
  if (rel && /^uploads\/kendaraan\/[a-z0-9._-]+$/i.test(rel)) {
    const abs = path.join(BASE_PATH, 'public', rel);
    if (is_file(abs)) {
      try {
        fs.unlinkSync(abs);
      } catch (err) {
        // abaikan, sama seperti @unlink
      }
    }
  }
}

module.exports = { store, ada, privatePath, deletePublic, mimeDari };
