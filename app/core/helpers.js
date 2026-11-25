'use strict';

const fs = require('fs');
const path = require('path');
const { BASE_PATH, config: CONFIG } = require('../bootstrap');
const { ctx, session } = require('./context');
const { Redirect } = require('./errors');

/* ------------------------------------------------------------ waktu (padanan time/strtotime/date PHP) */

function time() {
  return Math.floor(Date.now() / 1000);
}

function awalHari(d) {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

/**
 * Ubah teks tanggal menjadi detik Unix (zona waktu aplikasi), atau false bila tidak valid.
 * Mendukung 'Y-m-d', 'Y-m-d H:i[:s]', 'Y-m-dTH:i' (input datetime-local), 'today', '+N day', '-N day',
 * dan format lain yang dipahami Date.parse.
 */
function strtotime(value, now = null) {
  if (value === null || value === undefined) return false;
  const s = String(value).trim();
  if (s === '') return false;
  const base = now === null ? new Date() : new Date(now * 1000);
  if (s === 'now') return Math.floor(base.getTime() / 1000);
  if (s === 'today') return Math.floor(awalHari(base).getTime() / 1000);
  let m = /^([+-]\d+)\s*(day|days|hour|hours|minute|minutes)$/i.exec(s);
  if (m) {
    const n = parseInt(m[1], 10);
    const d = new Date(base.getTime());
    const unit = m[2].toLowerCase();
    if (unit.startsWith('day')) d.setDate(d.getDate() + n);
    else if (unit.startsWith('hour')) d.setHours(d.getHours() + n);
    else d.setMinutes(d.getMinutes() + n);
    return Math.floor(d.getTime() / 1000);
  }
  m = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T ](\d{1,2}):(\d{2})(?::(\d{2}))?(?:\.\d+)?)?$/.exec(s);
  if (m) {
    const [y, mo, d, h, mi, se] = [m[1], m[2], m[3], m[4] || 0, m[5] || 0, m[6] || 0].map(Number);
    if (mo < 1 || mo > 12 || d < 1 || d > 31 || h > 24 || mi > 59 || se > 59) return false;
    return Math.floor(new Date(y, mo - 1, d, h, mi, se).getTime() / 1000);
  }
  const t = Date.parse(s);
  return Number.isNaN(t) ? false : Math.floor(t / 1000);
}

function pad2(n) {
  return String(n).padStart(2, '0');
}

/** Format tanggal ala date() PHP: Y m d j n H i s c, dan \ untuk karakter literal. */
function date(format, ts = null) {
  const d = new Date((ts === null ? time() : ts) * 1000);
  let out = '';
  for (let i = 0; i < format.length; i++) {
    const ch = format[i];
    if (ch === '\\') {
      out += format[++i] || '';
      continue;
    }
    switch (ch) {
      case 'Y': out += d.getFullYear(); break;
      case 'm': out += pad2(d.getMonth() + 1); break;
      case 'n': out += d.getMonth() + 1; break;
      case 'd': out += pad2(d.getDate()); break;
      case 'j': out += d.getDate(); break;
      case 'H': out += pad2(d.getHours()); break;
      case 'i': out += pad2(d.getMinutes()); break;
      case 's': out += pad2(d.getSeconds()); break;
      case 'c': {
        const off = -d.getTimezoneOffset();
        const sign = off >= 0 ? '+' : '-';
        out += date('Y-m-d\\TH:i:s', Math.floor(d.getTime() / 1000)) + sign + pad2(Math.floor(Math.abs(off) / 60)) + ':' + pad2(Math.abs(off) % 60);
        break;
      }
      default: out += ch;
    }
  }
  return out;
}

/* ------------------------------------------------------------ angka & teks */

function number_format(n, decimals = 0, decPoint = '.', thousandsSep = ',') {
  const num = Number(n) || 0;
  const neg = num < 0;
  const fixed = Math.abs(num).toFixed(decimals);
  let [int, frac] = fixed.split('.');
  int = int.replace(/\B(?=(\d{3})+(?!\d))/g, thousandsSep);
  const s = frac ? int + decPoint + frac : int;
  return neg && Number(fixed) !== 0 ? '-' + s : s;
}

function ucfirst(s) {
  s = String(s);
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function intval(v) {
  const n = parseInt(v, 10);
  return Number.isNaN(n) ? 0 : n;
}

function rtrimChars(s, chars) {
  let end = s.length;
  while (end > 0 && chars.includes(s[end - 1])) end--;
  return s.slice(0, end);
}

/* ------------------------------------------------------------ konfigurasi & URL */

function config(key, def = null) {
  let value = CONFIG;
  for (const part of key.split('.')) {
    if (value === null || typeof value !== 'object' || !(part in value)) return def;
    value = value[part];
  }
  return value;
}

/** Escape untuk HTML. */
function e(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function base_url() {
  return String(config('app.base_url', '') || '').replace(/\/+$/, '');
}

function urlencode(s) {
  return encodeURIComponent(String(s))
    .replace(/[!'()*~]/g, (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase())
    .replace(/%20/g, '+');
}

/** Padanan http_build_query PHP (array => key[0]=a&key[1]=b). */
function http_build_query(obj, prefix = null) {
  const parts = [];
  for (const [k, v] of Object.entries(obj)) {
    if (v === null || v === undefined) continue;
    const key = prefix === null ? k : `${prefix}[${k}]`;
    if (typeof v === 'object') {
      const nested = http_build_query(v, key);
      if (nested) parts.push(nested);
    } else {
      const val = v === true ? '1' : v === false ? '0' : v;
      parts.push(urlencode(key) + '=' + urlencode(val));
    }
  }
  return parts.join('&');
}

function kosong(v) {
  return v === null || v === undefined || v === '' || (Array.isArray(v) && v.length === 0);
}

/** URL halaman: url('katalog', {jenis: 'motor'}) => /index.php?r=katalog&jenis=motor */
function url(route = 'home', params = {}) {
  let query = route === 'home' ? { ...params } : { r: route, ...params };
  query = Object.fromEntries(Object.entries(query).filter(([, v]) => !kosong(v)));
  const qs = http_build_query(query).replace(/%2F/g, '/');
  return base_url() + '/index.php' + (qs ? '?' + qs : '');
}

function absolute_url(route, params = {}) {
  const c = ctx();
  const req = c && c.req;
  const host = (req && req.get('host')) || 'localhost';
  const proto = req && req.secure ? 'https://' : 'http://';
  const u = url(route, params);
  return /^https?:\/\//.test(u) ? u : proto + host + u;
}

function asset(p) {
  const file = path.join(BASE_PATH, 'public', p.replace(/^\/+/, ''));
  let v = '1';
  try {
    v = String(Math.floor(fs.statSync(file).mtimeMs / 1000));
  } catch (err) {
    // berkas tidak ada: tetap kembalikan URL dengan versi bawaan
  }
  return base_url() + '/' + p.replace(/^\/+/, '') + '?v=' + v;
}

function is_file(abs) {
  try {
    return fs.statSync(abs).isFile();
  } catch (err) {
    return false;
  }
}

/** Foto kendaraan (publik). */
function foto_kendaraan(p) {
  if (!p || !is_file(path.join(BASE_PATH, 'public', String(p).replace(/^\/+/, '')))) {
    return asset('assets/img/kendaraan-placeholder.svg');
  }
  return base_url() + '/' + String(p).replace(/^\/+/, '');
}

/** Berkas privat (KTP, SIM, bukti bayar) dilayani lewat controller berizin. */
function file_url(p) {
  return p ? url('berkas', { f: p }) : '';
}

function redirect(route, params = {}) {
  throw new Redirect(url(route, params));
}

function redirect_to(uri) {
  // hanya izinkan path lokal agar tidak bisa dipakai untuk open redirect
  if (typeof uri !== 'string' || !uri.startsWith('/') || uri.startsWith('//')) {
    uri = url('home');
  }
  throw new Redirect(uri);
}

function flash(type, message) {
  require('./session').flash(type, message);
}

function old(key, def = '') {
  const s = session();
  const o = (s && s._old) || {};
  const v = o[key] ?? def;
  return e(Array.isArray(v) || (v !== null && typeof v === 'object') ? '' : v);
}

function csrf_field() {
  return '<input type="hidden" name="_token" value="' + e(require('./csrf').token()) + '">';
}

function auth_user() {
  return require('./auth').user();
}

function auth_admin() {
  return require('./auth').admin();
}

function request_method() {
  const c = ctx();
  const m = c && c.req ? c.req.method.toUpperCase() : 'GET';
  return m === 'HEAD' ? 'GET' : m;
}

/** Nilai mentah dari body (POST) atau query string (GET), seperti $_POST[...] ?? $_GET[...]. */
function raw_input(key) {
  const c = ctx();
  if (!c || !c.req) return undefined;
  const body = c.req.body || {};
  const query = c.req.query || {};
  return body[key] ?? query[key];
}

function input(key, def = null) {
  let v = raw_input(key) ?? def;
  // parameter ganda (?q=a&q=b) memakai nilai terakhir, seperti PHP
  if (Array.isArray(v)) v = v.length ? v[v.length - 1] : def;
  return typeof v === 'string' ? v.trim() : v;
}

function current_route() {
  const c = ctx();
  const r = c && c.req ? c.req.query.r : undefined;
  return typeof r === 'string' ? r : 'home';
}

function active_route(...routes) {
  const cur = current_route();
  return routes.some((r) => cur === r || cur.startsWith(r + '/'));
}

/* ------------------------------------------------------------ format */

function rupiah(amount, prefix = true) {
  const a = Number(amount) || 0;
  const n = number_format(Math.abs(a), 0, ',', '.');
  return (a < 0 ? '-' : '') + (prefix ? 'Rp ' + n : n);
}

/** 1.250.000 -> Rp 1,25 jt ; 250.000 -> Rp 250rb */
function rupiah_singkat(amount) {
  const a = Number(amount) || 0;
  if (a >= 1000000) {
    return 'Rp ' + rtrimChars(rtrimChars(number_format(a / 1000000, 2, ',', '.'), '0'), ',') + ' jt';
  }
  if (a >= 1000) {
    return 'Rp ' + rtrimChars(rtrimChars(number_format(a / 1000, 1, ',', '.'), '0'), ',') + 'rb';
  }
  return rupiah(a);
}

const BULAN = ['', 'Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
const BULAN_PANJANG = ['', 'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];

function tgl(datetime, withTime = true) {
  if (!datetime) return '—';
  const t = strtotime(datetime);
  const s = date('j', t) + ' ' + BULAN[Number(date('n', t))] + ' ' + date('Y', t);
  return withTime ? s + ', ' + date('H:i', t) + ' WIB' : s;
}

function tgl_panjang(d) {
  if (!d) return '—';
  const t = strtotime(d);
  return date('j', t) + ' ' + BULAN_PANJANG[Number(date('n', t))] + ' ' + date('Y', t);
}

function bulan_tahun(d) {
  if (!d) return '—';
  const t = strtotime(d);
  return BULAN[Number(date('n', t))] + ' ' + date('Y', t);
}

function jam(datetime) {
  return datetime ? date('H:i', strtotime(datetime)) + ' WIB' : '—';
}

function durasi(hours) {
  hours = intval(hours);
  const d = Math.trunc(hours / 24);
  const h = hours % 24;
  const parts = [];
  if (d) parts.push(d + ' Hari');
  if (h) parts.push(h + ' Jam');
  return parts.length ? parts.join(' ') : '0 Jam';
}

function km(n) {
  return number_format(Number(n) || 0, 0, ',', '.') + ' km';
}

function angka(n) {
  return number_format(Number(n) || 0, 0, ',', '.');
}

/** Nilai untuk input datetime-local. */
function dt_input(datetime) {
  return datetime ? date('Y-m-d\\TH:i', strtotime(datetime)) : '';
}

function mask_nik(nik) {
  return nik ? String(nik).slice(0, 6) + '••••••' + String(nik).slice(-4) : '—';
}

function initials(name) {
  const parts = String(name).trim().split(/\s+/);
  const s = (Array.from(parts[0] || '')[0] || '') + (Array.from(parts[1] || '')[0] || '');
  return (s !== '' ? s : 'R').toUpperCase();
}

/* ------------------------------------------------------------ label domain */

function nama_kendaraan(k) {
  return ((k.merek || '') + ' ' + (k.model || '')).trim();
}

function label_sim(jenis) {
  return { A: 'SIM A', C: 'SIM C', A_C: 'SIM A & C' }[jenis] || '—';
}

/** SIM A untuk mobil, SIM C untuk motor. */
function sim_cocok(jenisSim, jenisKendaraan) {
  return jenisSim === 'A_C' || (jenisSim === 'A' && jenisKendaraan === 'mobil') || (jenisSim === 'C' && jenisKendaraan === 'motor');
}

function label_metode(m) {
  return {
    qris: 'QRIS',
    virtual_account: 'Virtual Account',
    transfer_manual: 'Transfer Bank (Manual)',
    gopay: 'GoPay',
  }[m] || '—';
}

function label_bbm(b) {
  return { bensin: 'Bensin', diesel: 'Diesel', listrik: 'Listrik (EV)', hybrid: 'Hybrid' }[b] || ucfirst(b);
}

function label_transmisi(t) {
  return { automatic: 'Automatic', manual: 'Manual' }[t] || ucfirst(t);
}

function label_kondisi(k) {
  return { baik: 'Baik / Mulus', rusak_ringan: 'Rusak Ringan', rusak_berat: 'Rusak Berat' }[k] || '—';
}

/** rekening_deposit disimpan "BANK - NOMOR - NAMA". */
function rekening(r) {
  const s = String(r ?? '');
  const all = s.split(' - ');
  const p = all.length > 3 ? [all[0], all[1], all.slice(2).join(' - ')] : all;
  return { bank: (p[0] || '').trim(), nomor: (p[1] || '').trim(), nama: (p[2] || '').trim() };
}

function rekening_samar(r) {
  const x = rekening(r);
  return x.nomor === '' ? '—' : x.bank + ' •••• ' + x.nomor.replace(/\D/g, '').slice(-4);
}

const STATUS = {
  // reservasi / pembayaran
  menunggu_pembayaran: ['Menunggu Pembayaran', 'warn', 'schedule'],
  menunggu_verifikasi: ['Menunggu Verifikasi', 'info', 'hourglass_top'],
  dikonfirmasi: ['Terkonfirmasi', 'info', 'event_available'],
  berjalan: ['Sedang Disewa', 'live', 'directions_car'],
  selesai: ['Selesai', 'ok', 'task_alt'],
  dibatalkan: ['Dibatalkan', 'muted', 'block'],
  kedaluwarsa: ['Kedaluwarsa', 'muted', 'timer_off'],
  terverifikasi: ['Terverifikasi', 'ok', 'verified'],
  ditolak: ['Ditolak', 'bad', 'cancel'],
  // kendaraan
  tersedia: ['Tersedia', 'ok', 'check_circle'],
  disewa: ['Sedang Disewa', 'live', 'key'],
  perawatan: ['Perawatan', 'warn', 'build'],
  nonaktif: ['Nonaktif', 'muted', 'visibility_off'],
  // akun
  aktif: ['Terverifikasi', 'ok', 'verified'],
  // kondisi
  baik: ['Baik / Mulus', 'ok', 'check_circle'],
  rusak_ringan: ['Rusak Ringan', 'warn', 'car_crash'],
  rusak_berat: ['Rusak Berat', 'bad', 'car_crash'],
};

function status_label(s) {
  return STATUS[s] ? STATUS[s][0] : ucfirst(String(s).replace(/_/g, ' '));
}

function status_badge(s, dot = true) {
  const [label, tone] = STATUS[s] || [ucfirst(String(s).replace(/_/g, ' ')), 'muted'];
  return '<span class="badge badge-' + tone + '">' + (dot ? '<span class="badge-dot"></span>' : '') + e(label) + '</span>';
}

function icon(name, cls = 'text-[20px]') {
  return '<span class="material-symbols-outlined ' + e(cls) + '" aria-hidden="true">' + e(name) + '</span>';
}

/* ------------------------------------------------------------ view helpers */

function view_partial(template, data = {}) {
  return require('./view').partial(template, data);
}

function logo(tagline = 'Fintech Mobility', small = false) {
  const box = small ? 'w-9 h-9' : 'w-10 h-10';
  return '<span class="flex items-center gap-2.5"><span class="' + box + ' rounded-xl bg-primary-container flex items-center justify-center shadow-brand shrink-0">'
    + icon('electric_moped', 'text-white text-[22px]') + '</span><span class="flex flex-col leading-none">'
    + '<span class="text-[20px] font-bold tracking-tight text-on-surface">Rentify</span>'
    + (tagline !== '' ? '<span class="text-[10px] font-semibold tracking-[0.12em] uppercase text-gray-400 mt-1">' + e(tagline) + '</span>' : '')
    + '</span></span>';
}

function view_flashes(flashes, wrap = 'wrap') {
  if (!flashes || !flashes.length) return '';
  const icons = { success: 'check_circle', error: 'error', info: 'info' };
  let html = '<div class="' + wrap + ' pt-4 flex flex-col gap-2" data-flash-stack>';
  for (const f of flashes) {
    const type = ['success', 'error', 'info'].includes(f.type) ? f.type : 'info';
    html += '<div class="flash flash-' + type + '" role="' + (type === 'error' ? 'alert' : 'status') + '">'
      + icon(icons[type], 'text-[20px] shrink-0')
      + '<p class="flex-1">' + e(f.message) + '</p>'
      + '<button type="button" class="opacity-60 hover:opacity-100" data-dismiss aria-label="Tutup">' + icon('close', 'text-[18px]') + '</button></div>';
  }
  return html + '</div>';
}

function field_error(errors, field) {
  return errors && errors[field] !== undefined ? '<p class="field-error">' + icon('error', 'text-[14px]') + e(errors[field]) + '</p>' : '';
}

function invalid(errors, field) {
  return errors && errors[field] !== undefined ? ' is-invalid' : '';
}

/** 24 Okt 10:00 */
function tgl_singkat(datetime) {
  if (!datetime) return '—';
  const t = strtotime(datetime);
  return date('j', t) + ' ' + BULAN[Number(date('n', t))] + ' ' + date('H:i', t);
}

/** BBM yang disarankan untuk unit tertentu (null bila tidak ada rekomendasi khusus). */
function rekomendasi_bbm(v) {
  if ((v.jenis_kendaraan || '') !== 'mobil') return null;
  if ((v.bahan_bakar || '') === 'diesel') return 'Dexlite';
  if ((v.bahan_bakar || '') === 'bensin' && /zenix|hr-v/i.test(String(v.model || ''))) return 'Pertamax';
  return null;
}

/** JSON aman untuk disisipkan di dalam <script> (padanan json_encode dengan JSON_HEX_TAG|AMP|APOS|QUOT). */
function json(value) {
  return JSON.stringify(value)
    .replace(/\\"/g, '\\u0022')
    .replace(/\//g, '\\/')
    .replace(/</g, '\\u003C')
    .replace(/>/g, '\\u003E')
    .replace(/&/g, '\\u0026')
    .replace(/'/g, '\\u0027');
}

module.exports = {
  BASE_PATH,
  time, strtotime, date, number_format, ucfirst, intval,
  config, e, base_url, url, absolute_url, http_build_query, asset, is_file, foto_kendaraan, file_url,
  redirect, redirect_to, flash, old, csrf_field, auth_user, auth_admin, request_method, raw_input, input,
  current_route, active_route,
  rupiah, rupiah_singkat, BULAN, BULAN_PANJANG, tgl, tgl_panjang, bulan_tahun, jam, durasi, km, angka,
  dt_input, mask_nik, initials,
  nama_kendaraan, label_sim, sim_cocok, label_metode, label_bbm, label_transmisi, label_kondisi,
  rekening, rekening_samar, STATUS, status_label, status_badge, icon,
  view_partial, logo, view_flashes, field_error, invalid, tgl_singkat, rekomendasi_bbm, json,
};
