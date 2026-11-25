/**
 * Konfigurasi Rentify.
 * Nilai bawaan sudah cocok untuk XAMPP (MySQL user root tanpa password).
 * Jika perlu mengubah sesuatu, salin file ini menjadi config.js lalu edit config.js.
 */
module.exports = {
  app: {
    name: 'Rentify',
    env: 'local',          // 'local' = tampilkan detail error & tautan reset sandi di layar
    timezone: 'Asia/Jakarta',
    port: 8000,
    base_url: '',          // kosongkan untuk deteksi otomatis
    key: 'rentify-ganti-dengan-teks-acak-panjang', // kunci tanda tangan sesi & tautan reset sandi
  },
  db: {
    host: '127.0.0.1',
    port: 3306,
    name: 'rentify',
    user: 'root',
    pass: '',
    charset: 'utf8mb4',
  },
  // Aturan bisnis (dipakai oleh method hitungBiayaSewa, hitungDenda, dsb.)
  aturan: {
    batas_bayar_menit: 60,     // reservasi belum dibayar kedaluwarsa setelah ini
    paket_harian_kali: 8,      // tarif paket 24 jam = 8 x tarif per jam
    diskon_long_trip: { min_jam: 72, persen: 10 },
    toleransi_telat_menit: 60, // terlambat <= 60 menit tidak didenda
    kuota_km_per_hari: 250,    // informasi saat inspeksi (tidak didenda)
    ambil_paling_awal_jam: 24, // serah terima boleh dicatat mulai X jam sebelum jadwal
  },
  // Lokasi Armada: GPS tracker mengirim lokasi ke POST ?r=api/gps dengan token ini
  gps: {
    token: 'rentify-gps-ganti-dengan-teks-acak-panjang', // header X-GPS-Token / field token
    basi_menit: 60,   // lokasi lebih tua dari ini ditandai "belum diperbarui" di peta
    pusat_peta: [-6.2297465, 106.8295210], // titik tengah peta bila belum ada lokasi
  },
  upload: {
    max_bytes: 5 * 1024 * 1024,
  },
  perusahaan: {
    nama: 'PT Rentify Mobilitas Digital',
    alamat_pool: 'Rentify Hub Cilandak, Jl. TB Simatupang Kav. 18, Jakarta Selatan',
    telepon_darurat: '1500-736',
    whatsapp: '6281500736000',
    va_prefix: { BCA: '8801', MANDIRI: '8902', BNI: '9881', BRI: '2671' },
    rekening_manual: { bank: 'BCA', nomor: '880 129 1088', nama: 'PT Rentify Mobilitas Digital' },
  },
};
