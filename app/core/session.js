'use strict';

const { session } = require('./context');

function flash(type, message) {
  const s = session();
  if (!s._flash) s._flash = [];
  s._flash.push({ type, message });
}

/** @returns {Array<{type:string,message:string}>} */
function pullFlash() {
  const s = session();
  const f = (s && s._flash) || [];
  if (s) delete s._flash;
  return f;
}

function keepOld(data) {
  const copy = { ...data };
  delete copy.password;
  delete copy.password_confirmation;
  delete copy.password_lama;
  delete copy._token;
  session()._old = copy;
}

function setErrors(errors) {
  session()._errors = errors;
}

/** Dipanggil saat merender view: ambil nilai lama & error lalu hapus. */
function consumeFormState() {
  const s = session();
  const state = { old: (s && s._old) || {}, errors: (s && s._errors) || {} };
  if (s) delete s._errors;
  return state;
}

function clearOld() {
  const s = session();
  if (s) delete s._old;
}

/** Ganti ID sesi (mencegah session fixation) tanpa membuang isinya, seperti session_regenerate_id(true). */
function regenerate(req) {
  return new Promise((resolve, reject) => {
    const data = { ...req.session };
    delete data.cookie;
    req.session.regenerate((err) => {
      if (err) return reject(err);
      Object.assign(req.session, data);
      resolve();
    });
  });
}

module.exports = { flash, pullFlash, keepOld, setErrors, consumeFormState, clearOld, regenerate };
