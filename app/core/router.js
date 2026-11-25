'use strict';

const Auth = require('./auth');
const Csrf = require('./csrf');
const { session } = require('./context');
const { HttpException } = require('./errors');
const { flash, redirect, request_method, current_route } = require('./helpers');

/**
 * Router sederhana berbasis parameter ?r= (URL sama seperti versi sebelumnya: /index.php?r=katalog).
 * Opsi 'auth': 'user' | 'admin' | 'guest'; 'csrf': false (lewati cek CSRF).
 */
class Router {
  constructor() {
    this.routes = {};
  }

  get(route, handler, options = {}) {
    this.routes['GET ' + route] = [handler[0], handler[1], options];
  }

  post(route, handler, options = {}) {
    this.routes['POST ' + route] = [handler[0], handler[1], options];
  }

  /** @returns {Promise<string|undefined>} isi respons, atau undefined bila controller sudah mengirim sendiri */
  async dispatch(req) {
    const route = current_route();
    const method = request_method();
    const key = method + ' ' + route;

    if (!this.routes[key]) {
      const other = method === 'GET' ? 'POST ' : 'GET ';
      throw new HttpException(this.routes[other + route] ? 405 : 404, 'Halaman tidak ditemukan.');
    }

    const [Klass, action, options] = this.routes[key];

    // 'csrf: false' hanya untuk endpoint mesin (mis. GPS tracker) yang memakai token sendiri.
    if (method === 'POST' && (options.csrf ?? true)) {
      Csrf.verify();
    }

    switch (options.auth ?? null) {
      case 'user':
        if (!Auth.user()) {
          if (method === 'GET') session().intended = req.originalUrl || null;
          flash('info', 'Masuk sebagai penyewa terlebih dahulu untuk melanjutkan.');
          redirect('login');
        }
        break;
      case 'admin':
        if (!Auth.admin()) {
          if (method === 'GET') session().intended_admin = req.originalUrl || null;
          flash('info', 'Masuk sebagai pengelola armada untuk membuka portal admin.');
          redirect('login', { peran: 'admin' });
        }
        break;
      case 'guest':
        if (Auth.user() && (req.query.peran || '') !== 'admin') {
          redirect('reservasi');
        }
        break;
    }

    const controller = new Klass();
    return controller[action]();
  }
}

module.exports = Router;
