'use strict';

const Controller = require('../core/controller');

class BantuanController extends Controller {
  async index() {
    return this.view('bantuan/index', { title: 'Ketentuan & Syarat' });
  }
}

module.exports = BantuanController;
