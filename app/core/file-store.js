'use strict';

const fs = require('fs');
const path = require('path');
const session = require('express-session');

/**
 * Penyimpanan sesi berbasis berkas di storage/sessions (seperti sesi bawaan PHP),
 * sehingga login tidak hilang saat server dijalankan ulang.
 */
class FileStore extends session.Store {
  constructor(dir, maxAgeHari = 7) {
    super();
    this.dir = dir;
    fs.mkdirSync(dir, { recursive: true });
    this.bersihkan(maxAgeHari * 24 * 3600 * 1000);
  }

  file(sid) {
    return path.join(this.dir, String(sid).replace(/[^a-zA-Z0-9_-]/g, '') + '.json');
  }

  get(sid, cb) {
    fs.readFile(this.file(sid), 'utf8', (err, txt) => {
      if (err) return cb(err.code === 'ENOENT' ? null : err, null);
      try {
        cb(null, JSON.parse(txt));
      } catch (e) {
        cb(null, null);
      }
    });
  }

  set(sid, data, cb) {
    fs.writeFile(this.file(sid), JSON.stringify(data), 'utf8', (err) => cb && cb(err || null));
  }

  destroy(sid, cb) {
    fs.unlink(this.file(sid), (err) => cb && cb(err && err.code !== 'ENOENT' ? err : null));
  }

  touch(sid, data, cb) {
    const now = new Date();
    fs.utimes(this.file(sid), now, now, () => cb && cb(null));
  }

  /** Hapus sesi yang lama tidak dipakai. */
  bersihkan(maxAgeMs) {
    let files = [];
    try {
      files = fs.readdirSync(this.dir);
    } catch (err) {
      return;
    }
    const batas = Date.now() - maxAgeMs;
    for (const f of files) {
      if (!f.endsWith('.json')) continue;
      const p = path.join(this.dir, f);
      try {
        if (fs.statSync(p).mtimeMs < batas) fs.unlinkSync(p);
      } catch (err) {
        // abaikan berkas yang sedang dipakai
      }
    }
  }
}

module.exports = FileStore;
