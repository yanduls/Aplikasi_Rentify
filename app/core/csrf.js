'use strict';

const crypto = require('crypto');
const { ctx, session } = require('./context');
const { HttpException } = require('./errors');

function token() {
  const s = session();
  if (!s._csrf) {
    s._csrf = crypto.randomBytes(32).toString('hex');
  }
  return s._csrf;
}

function hashEquals(a, b) {
  const x = Buffer.from(String(a));
  const y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

function verify() {
  const req = ctx().req;
  const sent = (req.body && req.body._token) ?? req.get('x-csrf-token') ?? '';
  if (typeof sent !== 'string' || !hashEquals(token(), sent)) {
    throw new HttpException(419, 'Sesi formulir sudah kedaluwarsa. Muat ulang halaman lalu coba lagi.');
  }
}

module.exports = { token, verify, hashEquals };
