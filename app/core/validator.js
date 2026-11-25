'use strict';

const { strtotime } = require('./helpers');

/**
 * Validasi ringkas. Contoh:
 *   const v = new Validator(req.body);
 *   v.required('email', 'Email').email('email').min('password', 8, 'Kata sandi');
 */
class Validator {
  constructor(data) {
    this.data = data || {};
    this.errs = {};
  }

  value(field) {
    const v = this.data[field] ?? '';
    return typeof v === 'string' ? v.trim() : '';
  }

  add(field, message) {
    if (this.errs[field] === undefined) this.errs[field] = message;
  }

  required(field, label) {
    if (this.value(field) === '') this.add(field, `${label} wajib diisi.`);
    return this;
  }

  email(field) {
    const v = this.value(field);
    if (v !== '' && !/^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?)+$/.test(v)) {
      this.add(field, 'Format email belum benar, contoh: nama@domain.com.');
    }
    return this;
  }

  min(field, min, label) {
    const v = this.value(field);
    if (v !== '' && Array.from(v).length < min) this.add(field, `${label} minimal ${min} karakter.`);
    return this;
  }

  max(field, max, label) {
    if (Array.from(this.value(field)).length > max) this.add(field, `${label} maksimal ${max} karakter.`);
    return this;
  }

  digits(field, len, label) {
    const v = this.value(field);
    if (v !== '' && !new RegExp('^\\d{' + len + '}$').test(v)) this.add(field, `${label} harus ${len} digit angka.`);
    return this;
  }

  phone(field) {
    const v = this.value(field);
    if (v !== '' && !/^(\+62|62|0)8\d{7,12}$/.test(v.replace(/[\s-]/g, ''))) {
      this.add(field, 'Nomor telepon tidak valid, contoh: 081234567890.');
    }
    return this;
  }

  same(field, other, message) {
    if (this.value(field) !== this.value(other)) this.add(other, message);
    return this;
  }

  in(field, allowed, label) {
    const v = this.value(field);
    if (v !== '' && !allowed.includes(v)) this.add(field, `${label} tidak valid.`);
    return this;
  }

  numeric(field, label, min = 0) {
    const v = this.value(field);
    if (v !== '' && (!/^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/.test(v) || Number(v) < min)) {
      this.add(field, `${label} harus berupa angka` + (min > 0 ? ` minimal ${min}.` : ' yang valid.'));
    }
    return this;
  }

  date(field, label) {
    const v = this.value(field);
    if (v !== '' && strtotime(v) === false) this.add(field, `${label} tidak valid.`);
    return this;
  }

  custom(ok, field, message) {
    if (!ok) this.add(field, message);
    return this;
  }

  fails() {
    return Object.keys(this.errs).length > 0;
  }

  errors() {
    return this.errs;
  }
}

module.exports = Validator;
