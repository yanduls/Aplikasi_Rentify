'use strict';

const { ctx, session } = require('./context');
const Session = require('./session');

/**
 * Sesi login. Penyewa (tabel `user`) dan pengelola (tabel `admin`)
 * adalah dua entitas terpisah sesuai ERD, jadi sesinya juga terpisah.
 *
 * Data akun dimuat sekali di awal setiap permintaan (Auth.load) sehingga
 * user() dan admin() bisa dipanggil langsung dari view.
 */
function cache() {
  const c = ctx();
  if (!c.cache) c.cache = {};
  return c.cache;
}

async function load() {
  const User = require('../models/User');
  const Admin = require('../models/Admin');
  const s = session();
  const cc = cache();

  const idUser = s.id_user || null;
  let u = idUser ? await User.find(Number(idUser)) : null;
  if (u && u.status_akun === 'nonaktif') u = null;
  if (!u) delete s.id_user;
  cc.user = u;

  const idAdmin = s.id_admin || null;
  const a = idAdmin ? await Admin.find(Number(idAdmin)) : null;
  if (!a) delete s.id_admin;
  cc.admin = a;
}

function user() {
  return cache().user || null;
}

function admin() {
  return cache().admin || null;
}

function id() {
  const u = user();
  return u ? Number(u.id_user) : null;
}

function adminId() {
  const a = admin();
  return a ? Number(a.id_admin) : null;
}

async function loginUser(u) {
  await Session.regenerate(ctx().req);
  session().id_user = Number(u.id_user);
  cache().user = u;
}

async function loginAdmin(a) {
  await Session.regenerate(ctx().req);
  session().id_admin = Number(a.id_admin);
  cache().admin = a;
}

async function logoutUser() {
  delete session().id_user;
  await Session.regenerate(ctx().req);
  cache().user = null;
}

async function logoutAdmin() {
  delete session().id_admin;
  await Session.regenerate(ctx().req);
  cache().admin = null;
}

/** Muat ulang data akun (mis. setelah profil diubah). */
async function refresh() {
  await load();
}

module.exports = { load, user, admin, id, adminId, loginUser, loginAdmin, logoutUser, logoutAdmin, refresh };
