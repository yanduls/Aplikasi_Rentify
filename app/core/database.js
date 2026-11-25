'use strict';

const mysql = require('mysql2/promise');
const { config } = require('./helpers');
const { ctx, run } = require('./context');

let pool = null;

/** Selisih zona waktu aplikasi dalam format MySQL, mis. '+07:00'. */
function offsetZona() {
  const off = -new Date().getTimezoneOffset();
  const sign = off >= 0 ? '+' : '-';
  const a = Math.abs(off);
  return sign + String(Math.floor(a / 60)).padStart(2, '0') + ':' + String(a % 60).padStart(2, '0');
}

function getPool() {
  if (pool === null) {
    const c = config('db');
    pool = mysql.createPool({
      host: c.host,
      port: c.port,
      user: c.user,
      password: c.pass,
      database: c.name,
      charset: c.charset,
      namedPlaceholders: true, // mendukung :nama seperti PDO, juga ? untuk parameter berurutan
      dateStrings: true,       // DATE/DATETIME dikembalikan sebagai teks 'Y-m-d H:i:s', sama seperti PDO
      connectionLimit: 10,
    });
    // Samakan zona waktu database dengan aplikasi (WIB).
    pool.pool.on('connection', (conn) => {
      conn.query("SET time_zone = '" + offsetZona() + "'");
    });
  }
  return pool;
}

/** Koneksi aktif: koneksi transaksi bila sedang di dalam DB.transaction(), selain itu pool. */
function koneksi() {
  const c = ctx();
  return c && c.conn ? c.conn : getPool();
}

async function query(sql, params = []) {
  const [result] = await koneksi().query(sql, params);
  return result;
}

async function all(sql, params = []) {
  return query(sql, params);
}

async function one(sql, params = []) {
  const rows = await query(sql, params);
  return rows.length ? rows[0] : null;
}

async function value(sql, params = []) {
  const row = await one(sql, params);
  if (!row) return null;
  const v = Object.values(row)[0];
  return v === undefined ? null : v;
}

async function insert(table, data) {
  const cols = Object.keys(data);
  const sql = `INSERT INTO \`${table}\` (${cols.map((c) => '`' + c + '`').join(', ')}) VALUES (${cols.map((c) => ':' + c).join(', ')})`;
  const res = await query(sql, data);
  return Number(res.insertId);
}

async function update(table, data, where, whereParams = {}) {
  const set = Object.keys(data).map((c) => `\`${c}\` = :set_${c}`).join(', ');
  const params = {};
  for (const [k, v] of Object.entries(data)) params['set_' + k] = v;
  const res = await query(`UPDATE \`${table}\` SET ${set} WHERE ${where}`, { ...params, ...whereParams });
  return res.affectedRows;
}

/** Jalankan fn di dalam transaksi; semua query di dalamnya memakai koneksi yang sama. */
async function transaction(fn) {
  const c = ctx();
  if (c && c.conn) {
    return fn();
  }
  const conn = await getPool().getConnection();
  try {
    await conn.beginTransaction();
    try {
      const result = await run({ ...(c || {}), conn }, fn);
      await conn.commit();
      return result;
    } catch (err) {
      await conn.rollback();
      throw err;
    }
  } finally {
    conn.release();
  }
}

async function tutup() {
  if (pool) {
    await pool.end();
    pool = null;
  }
}

module.exports = { getPool, query, all, one, value, insert, update, transaction, tutup };
