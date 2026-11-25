'use strict';

const fs = require('fs');
const path = require('path');

const BASE_PATH = path.resolve(__dirname, '..');

const configFile = path.join(BASE_PATH, 'app/config/config.js');
const config = require(fs.existsSync(configFile) ? configFile : path.join(BASE_PATH, 'app/config/config.example.js'));

// Semua perhitungan tanggal memakai zona waktu aplikasi (WIB).
process.env.TZ = (config.app && config.app.timezone) || 'Asia/Jakarta';

module.exports = { BASE_PATH, config };
