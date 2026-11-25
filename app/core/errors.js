'use strict';

class HttpException extends Error {
  constructor(status, message = '') {
    super(message);
    this.status = status;
  }
}

/**
 * Pelanggaran aturan bisnis (mis. unit sudah dipesan, SIM tidak cocok).
 * Pesannya aman ditampilkan ke pengguna. Sengaja kelas tersendiri
 * agar galat database tidak ikut tertangkap sebagai pesan pengguna.
 */
class AturanBisnis extends Error {}

/** Sinyal pengalihan: dilempar oleh redirect() lalu ditangani Router (pengganti header Location + exit). */
class Redirect {
  constructor(location) {
    this.location = location;
  }
}

module.exports = { HttpException, AturanBisnis, Redirect };
