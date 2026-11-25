# Rentify — Sewa Motor & Mobil Mudah dan Transparan

Aplikasi web rental kendaraan berbasis **JavaScript (Node.js 18+ dengan Express) + HTML (template EJS) + CSS (Tailwind) + MySQL/MariaDB**, dengan tampilan sesuai desain *Rentify Fintech Mobility*. Database mengikuti **ERD**, dan logikanya memakai nama method dari **Class Diagram** (lihat `docs/KESESUAIAN-ERD-CLASS-DIAGRAM.md`).

## Menjalankan di VS Code (Windows + XAMPP)

1. Pasang **Node.js 18 atau lebih baru** (https://nodejs.org, pilih versi LTS).
2. Di VS Code pilih **File → Open Folder** dan buka folder `rentify` (folder yang berisi `app`, `public`, `database`, dan `server.js`).
3. Buka **XAMPP Control Panel**, lalu klik **Start** pada **MySQL**. Apache hanya perlu dinyalakan bila ingin memakai phpMyAdmin; aplikasinya sendiri tidak memakai Apache.
4. Impor database: buka `http://localhost/phpmyadmin` → tab **Import** → pilih **`database/rentify.sql`** → **Import**.
   > File ini otomatis menghapus dan membuat ulang database `rentify`, termasuk menimpa versi lama.
5. Buka **Terminal → New Terminal**, lalu pasang dependensi (cukup sekali):
   ```powershell
   npm install
   ```
6. Jalankan server dengan **salah satu** cara berikut:
   - Tekan **`Ctrl + Shift + B`**. Task *Rentify: Jalankan server* sudah disiapkan di `.vscode/tasks.json`.
   - Atau ketik di terminal: `npm start` (atau `npm run dev` agar server otomatis dimuat ulang saat kode berubah).
7. Buka **http://localhost:8000**. Untuk menghentikan server, tekan `Ctrl + C` di terminal.

Jika MySQL memakai password atau port lain, salin `app/config/config.example.js` menjadi `app/config/config.js` lalu isi `pass` (atau `port`). Port web bisa diganti lewat `app.port` di file yang sama.

Ekstensi yang disarankan (VS Code akan menawarkannya otomatis): EJS language support, Tailwind CSS IntelliSense, dan SQLTools.

### Akun demo

| Peran | Email | Kata sandi |
|---|---|---|
| Admin (Pengelola Armada) | `admin@rentify.id` | `Admin#2026` |
| Penyewa | `penyewa@rentify.id` | `Rentify#2026` |
| Penyewa lain | `siti@`, `dimas@`, `jessica@`, `hendra@`, `rina@` (menunggu verifikasi), `agus@` (ditolak) + `rentify.id` | `Rentify#2026` |

Tanggal di data demo dihitung dari waktu impor, sehingga selalu ada unit yang sedang disewa, jatuh tempo kembali, menunggu pembayaran (dengan hitung mundur), dan menunggu verifikasi.

## Fitur

**Penyewa:** beranda, katalog dengan filter (jenis, kategori, transmisi, bahan bakar, kursi, jadwal), detail unit dengan simulasi biaya langsung, checkout (verifikasi KTP/SIM + rincian biaya), pembayaran (QRIS dan Virtual Account BCA/Mandiri/BNI/BRI, unggah bukti pembayaran wajib) dengan hitung mundur, Reservasi Saya, Ketentuan & Syarat (termasuk Peraturan Ketika Merental Kendaraan), profil (kontak, dokumen, sandi), pendaftaran 2 tahap, lupa/atur ulang sandi.

**Admin:** Ringkasan Unit, Serah Terima & Reservasi (serah terima awal, inspeksi pengembalian dengan kalkulator denda langsung, cetak BAST), Verifikasi Pembayaran, Validasi SIM & KTP, Kendaraan (CRUD + foto + status), Kategori (CRUD).

## Aturan bisnis (`app/config/config.example.js` → `aturan`)

- **Durasi sewa**: pilihan 3, 6, 9, 12 jam, 1 hari, atau beberapa hari (2–14 hari).
- **Biaya sewa**: per jam (dibulatkan ke atas). Setiap 24 jam penuh memakai paket harian = 8 × tarif per jam; sisa jam × tarif per jam, maksimal 1 paket. Ada diskon long-trip 10% untuk sewa ≥ 72 jam.
- **Pembayaran** = biaya sewa, dan harus dibayar dalam **60 menit**. Lewat dari itu reservasi otomatis kedaluwarsa.
- **Penyerahan mobil**: KTP atau KTM (bagi mahasiswa) asli ditahan pihak rental selama masa sewa.
- **BBM disarankan**: Pertamax (Innova Zenix, HR-V), Dexlite (Fortuner).
- **Syarat sewa**: akun terverifikasi admin, SIM A untuk mobil / SIM C untuk motor, SIM berlaku sampai sewa selesai.
- **Denda**: terlambat lebih dari 60 menit dikenai tarif per jam untuk setiap jam keterlambatan. Tidak ada denda selisih BBM. Denda kerusakan ditetapkan sesuai inspeksi.
- **Denda**: setelah inspeksi pengembalian, total denda (keterlambatan + kerusakan) otomatis menjadi tagihan `denda` yang dibayar penyewa lewat Reservasi Saya.
- Unit yang dikembalikan dalam kondisi **rusak berat** otomatis berstatus *perawatan*.

## Lokasi Armada (GPS tracker)

Menu admin **Lokasi Armada** (`?r=admin/lokasi`) menampilkan titik **lokasi terakhir** setiap unit yang reservasinya sedang *berjalan* di peta (Leaflet + OpenStreetMap, perlu internet). Peta tidak bergerak otomatis. Klik **Muat Ulang** untuk mengambil data terbaru. Lokasi yang lebih tua dari `gps.basi_menit` (bawaan 60 menit) ditandai oranye.

- Isi **ID GPS Tracker** (IMEI/ID perangkat) di form kendaraan.
- Tracker atau platform tracker mengirim lokasi ke `POST /?r=api/gps` dengan header `X-GPS-Token: <gps.token>`. Body-nya form-data atau JSON: `device_id`, `lat`, `lng`, dan `waktu` (opsional). Contoh:
  `curl -X POST "http://localhost:8000/?r=api/gps" -H "X-GPS-Token: rentify-gps-ganti-dengan-teks-acak-panjang" -d device_id=RTF-GPS-001 -d lat=-6.2297 -d lng=106.8295`
- Uji tanpa tracker: `node cli/lokasi.js RTF-GPS-001 -6.2297 106.8295`.
- Database lama (diimpor sebelum fitur ini ada): jalankan `database/migrasi-lokasi-gps.sql` sekali.
- **Ganti `gps.token`** di `config.js` sebelum dipakai sungguhan.

## Struktur folder

```
rentify/
├── .vscode/            tasks (Ctrl+Shift+B), launch (debug Node.js), settings, ekstensi
├── server.js           server web Express (pintu masuk semua halaman: /index.php?r=...)
├── package.json        dependensi Node.js (express, ejs, mysql2, express-session, multer, bcryptjs)
├── app/
│   ├── config/         config.example.js (salin ke config.js bila perlu)
│   ├── core/           Router, Database (mysql2), Auth, Csrf, Session, Validator, Upload, View, helpers
│   ├── models/         User, Admin, Kategori, Kendaraan, Reservasi, Pembayaran, Transaksi
│   ├── controllers/    halaman penyewa + admin/
│   ├── views/          layouts, partials, halaman (HTML/EJS + Tailwind)
│   └── routes.js       seluruh rute (?r=...)
├── database/           schema.sql, seed.sql, rentify.sql (gabungan — impor yang ini)
├── docs/               pemetaan ERD & class diagram
├── public/             assets (CSS, JS, font lokal) — satu-satunya folder yang bisa diakses langsung
│   └── uploads/kendaraan/
│       ├── mobil/      foto demo mobil (toyota-innova-zenix-2-0-v.jpg, honda-brio-rs.jpg, …)
│       ├── motor/      foto demo motor (honda-pcx-160-abs.jpg, yamaha-nmax-connected-165.jpg, …)
│       └── *.jpg       foto yang diunggah admin lewat menu Kendaraan
├── resources/          sumber Tailwind (opsional untuk build ulang CSS)
├── storage/uploads/    dokumen KTP/SIM & bukti bayar (privat, tidak bisa diakses langsung)
├── storage/sessions/   data sesi login (dibuat otomatis)
└── cli/                kedaluwarsa.js, lokasi.js
```

## Foto kendaraan

Foto demo disimpan di `public/uploads/kendaraan/mobil/` dan `.../motor/` dengan nama `merek-model.jpg` (1200 × 750 px, latar putih), lalu dicatat di kolom `kendaraan.foto_kendaraan` (misalnya `uploads/kendaraan/mobil/honda-brio-rs.jpg`). Untuk mengganti foto, timpa berkas dengan nama yang sama, atau unggah lewat **Admin → Kendaraan → Ubah**. Foto unggahan admin disimpan langsung di `uploads/kendaraan/`, sedangkan foto demo di subfolder tidak pernah dihapus aplikasi.

## Keamanan

Aplikasi memakai query berparameter (mysql2) di semua query, token CSRF di setiap form POST, kata sandi bcrypt, dan regenerasi sesi saat login. Unggahan divalidasi berdasarkan isi berkas **dan** ekstensinya (hanya JPG/PNG/WEBP, plus PDF untuk bukti bayar; maks. 5 MB). Dokumen privat hanya bisa dibuka pemiliknya dan admin, dan sesi penyewa terpisah dari sesi admin. Saldo dan jadwal diproses dalam transaksi database dengan penguncian baris (`SELECT … FOR UPDATE`).

## Opsional: build ulang CSS

CSS sudah jadi di `public/assets/css/app.css`. Kalau Anda mengubah class Tailwind di view, jalankan task **Rentify: Build ulang CSS**, atau jalankan `cd resources && npm install && npm run build:css`.

## Catatan versi lokal

Gateway pembayaran dan pengiriman email disimulasikan. Nomor VA dan QRIS hanya ilustrasi, dan semua pembayaran diverifikasi admin. Pada `env = local`, tautan reset sandi ditampilkan di layar (sekaligus dicatat di terminal server).

## Riwayat Pengembangan

Fitur Lokasi Armada (GPS) dan seluruh perubahan di bawah ini sudah diterapkan:

- Durasi sewa berupa pilihan paket (3/6/9/12 jam, per hari, beberapa hari); durasi minimal unit kini 3 jam.
- Pembayaran sewa hanya QRIS dan Virtual Account (GoPay dan transfer manual dihapus dari pilihan; data lama tetap terbaca).
- Fitur selisih BBM dihapus (input level BBM, denda, dan tampilannya). Kolom `bbm_awal`/`bbm_akhir`/`denda_bbm` dipertahankan di database agar skema tidak berubah.
- Filter "Tarif Sewa (per jam)" di katalog dihapus.
- Mobil: KTP atau KTM (mahasiswa) ditahan saat penyerahan.
- Rekomendasi BBM di halaman detail unit (Pertamax untuk Zenix dan HR-V, Dexlite untuk Fortuner).
- Menu "Bantuan & Syarat SIM" menjadi "Ketentuan & Syarat", dengan bagian "Peraturan Ketika Merental Kendaraan" (10 butir).
- Unit baru: Toyota Calya G Manual, Daihatsu Sigra X MT, Daihatsu Xenia 1.5. Letakkan fotonya di `public/uploads/kendaraan/mobil/` dengan nama `toyota-calya-g-manual.jpg`, `daihatsu-sigra-x-mt.jpg`, `daihatsu-xenia-1-5.jpg` (sementara tampil placeholder).
- Database lama (diimpor sebelum perubahan ini): jalankan `database/migrasi-ketentuan-baru.sql` sekali, atau impor ulang `database/rentify.sql`.

### Pembaruan berikutnya

- **Fitur Deposit & Refund dihapus seluruhnya**: tidak ada deposit di pembayaran, tidak ada halaman Kelola Deposit & Refund (penyewa) maupun Rekonsiliasi Saldo (admin), dan rekening refund tidak lagi diminta saat daftar/profil. Tabel `deposit` serta kolom `kendaraan.nilai_deposit` dan `reservasi.total_deposit` dihapus dari skema. Nilai enum `sewa_deposit` pada `pembayaran.jenis_pembayaran` dipertahankan hanya sebagai nama internal untuk pembayaran sewa.
- **Motor baru**: Piaggio Vespa Sprint, Yamaha Aerox Connected 155, Honda Scoopy, Honda Beat.
- **Jumlah unit**: setiap model (21 model) kini punya 3 unit dengan plat berbeda (total 63 unit). Katalog menampilkan **satu kartu per model** dengan keterangan "N dari M unit tersedia" (dihitung untuk periode yang dipilih, atau saat ini). Saat memesan, sistem otomatis memilihkan unit yang masih kosong dari model itu; bila semua unit terpakai pada periode tersebut, pesanan ditolak.
- **Foto kendaraan tidak wajib**: unit tanpa foto otomatis memakai gambar placeholder. Foto bisa ditambahkan kapan saja lewat Admin → Kendaraan → Ubah, atau dengan menaruh berkas sesuai nama di `public/uploads/kendaraan/`.
- Database lama: jalankan `database/migrasi-ketentuan-baru.sql` (sudah mencakup penghapusan deposit dan penambahan unit), atau impor ulang `database/rentify.sql`.

### Revisi 17-11-26

- Admin → Tambah/Ubah Kendaraan: teks nama method (`Kendaraan.tambahKendaraan()…`) dihapus dari judul halaman.
- Pendaftaran: penanda Tahap 1 dan Tahap 2 dirapikan dan diletakkan di tengah.
- No. SIM wajib **14 digit** angka (saat daftar dan ubah profil); selain itu muncul pesan "No. SIM harus 14 digit".
- Bukti pembayaran **wajib** diunggah: tombol "Konfirmasi Pembayaran" nonaktif sampai ada berkas. Hanya JPG, PNG, WEBP, atau PDF (isi dan ekstensi dicek) dengan ukuran maksimal 5 MB; berkas lain (.sql, .docx, .exe, .md, dll.) ditolak.
