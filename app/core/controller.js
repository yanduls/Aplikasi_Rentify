'use strict';

const View = require('./view');
const Session = require('./session');
const { ctx } = require('./context');
const { HttpException } = require('./errors');
const { flash, redirect } = require('./helpers');

class Controller {
  get req() {
    return ctx().req;
  }

  get res() {
    return ctx().res;
  }

  /** Data formulir (padanan $_POST). */
  get post() {
    return this.req.body || {};
  }

  view(template, data = {}, layout = 'main') {
    return View.render(template, data, layout);
  }

  json(data, status = 200) {
    this.res.status(status).type('application/json; charset=utf-8');
    return JSON.stringify(data);
  }

  /** Validasi gagal: simpan input & error lalu kembali ke formulir. */
  backWithErrors(errors, route, params = {}) {
    Session.keepOld(this.post);
    Session.setErrors(errors);
    flash('error', Object.values(errors)[0] || 'Periksa kembali isian formulir.');
    redirect(route, params);
  }

  intParam(key) {
    const body = this.req.body || {};
    const v = body[key] ?? this.req.query[key] ?? 0;
    return /^\s*[+-]?(\d+\.?\d*|\.\d+)\s*$/.test(String(v)) ? Math.trunc(Number(v)) : 0;
  }

  notFound(message = 'Data tidak ditemukan.') {
    throw new HttpException(404, message);
  }
}

module.exports = Controller;
