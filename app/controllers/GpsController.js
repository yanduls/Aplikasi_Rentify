'use strict';

const Controller = require('../core/controller');
const Kendaraan = require('../models/Kendaraan');
const { hashEquals } = require('../core/csrf');
const { config, date, time, strtotime } = require('../core/helpers');

function numerik(v) {
  return v !== null && v !== undefined && /^\s*[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?\s*$/.test(String(v));
}

/**
 * Penerima lokasi dari GPS tracker / platform tracker.
 * POST ?r=api/gps  (form-data atau JSON)
 *   device_id  ID/IMEI tracker sesuai kolom kendaraan.gps_device_id
 *   lat, lng   koordinat desimal (WGS84)
 *   waktu      opsional, waktu fix GPS (format apa pun yang dipahami Date.parse)
 * Autentikasi: header X-GPS-Token atau field token = config gps.token.
 */
class GpsController extends Controller {
  async terima() {
    const inp = this.req.body || {};

    const token = String(config('gps.token', ''));
    const sent = this.req.get('x-gps-token') ?? inp.token ?? '';
    if (token === '' || typeof sent !== 'string' || !hashEquals(token, sent)) {
      return this.json({ ok: false, pesan: 'Token tidak valid.' }, 401);
    }

    const device = String(inp.device_id ?? '').trim();
    const lat = inp.lat ?? null;
    const lng = inp.lng ?? null;
    if (device === '' || !numerik(lat) || !numerik(lng) || Math.abs(Number(lat)) > 90 || Math.abs(Number(lng)) > 180) {
      return this.json({ ok: false, pesan: 'device_id, lat, dan lng wajib diisi dengan benar.' }, 422);
    }

    let waktu = null;
    const ts = inp.waktu ? strtotime(String(inp.waktu)) : false;
    if (ts !== false) {
      waktu = date('Y-m-d H:i:s', Math.min(ts, time()));
    }

    if (!(await Kendaraan.perbaruiLokasi(device, Number(lat), Number(lng), waktu))) {
      return this.json({ ok: false, pesan: 'Tracker tidak terdaftar pada kendaraan mana pun.' }, 404);
    }
    return this.json({ ok: true });
  }
}

module.exports = GpsController;
