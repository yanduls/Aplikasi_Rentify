# Kesesuaian dengan ERD & Class Diagram

Dokumen ini menunjukkan di mana setiap entitas, atribut, relasi, dan method pada ERD serta Class Diagram Rentify diimplementasikan di kode.

## 1. Entitas → tabel database (`database/schema.sql`)

Ada **8 tabel**, sama dengan 8 entitas di ERD. Nama tabel dan kolomnya ditulis persis seperti di ERD.

| Entitas ERD | Tabel | Kolom |
|---|---|---|
| User | `user` | id_user, nama_lengkap, email, password, no_telepon, **alamat**¹, nik, jenis_sim, foto_ktp, foto_sim, no_sim_a, no_sim_c, no_sim (data lama), rekening_deposit, masa_berlaku_sim, status_akun |
| Admin | `admin` | id_admin, nama, email, password, no_telepon |
| Kategori | `kategori` | id_kategori, nama_kategori, jenis_kendaraan, id_admin (FK) |
| Kendaraan | `kendaraan` | id_kendaraan, id_kategori (FK), merek, model, tahun, plat_nomor, transmisi, bahan_bakar, kapasitas_penumpang, foto_kendaraan, deskripsi, pajak_tahunan, masaBerlaku_stnk, hargaSewa_perJam, nilai_deposit, durasi_min, durasi_max, status_kendaraan, id_admin (FK) |
| Reservasi | `reservasi` | id_reservasi, kode_reservasi, id_user (FK), id_kendaraan (FK), tanggal_mulai, tanggal_selesai, total_deposit, batas_pembayaran, durasi_hari, status_reservasi, biaya_sewa |
| Transaksi | `transaksi` | id_transaksi, id_reservasi (FK, UNIQUE), tgl_pengambilan, tgl_pengembalian, odometer_awal, odometer_akhir, bbm_awal, bbm_akhir, kondisi_pengembalian, denda_keterlambatan, denda_kerusakan, denda_bbm, total_bayar, id_admin (FK) |
| Deposit | `deposit` | id_deposit, id_reservasi (FK, UNIQUE), jumlah_deposit, potongan, status_deposit, jumlah_dikembalikan, tgl_pengembalian, id_admin (FK) |
| Pembayaran | `pembayaran` | id_pembayaran, id_reservasi (FK), status_pembayaran, jumlah_pembayaran, tgl_pembayaran, metode_pembayaran, bukti_pembayaran, jenis_pembayaran, id_admin (FK) |

¹ `alamat` tidak ada di ERD tetapi ada di Class Diagram (User `-alamat : string`) dan di desain form pendaftaran, jadi kolom ini ditambahkan.

## 2. Relasi & kardinalitas

| Relasi ERD | Kardinalitas | Implementasi |
|---|---|---|
| User **membuat** Reservasi | 1 : 0..* | `reservasi.id_user` → `user` (RESTRICT) |
| Kendaraan **dipesan** Reservasi | 1 : 0..* | `reservasi.id_kendaraan` → `kendaraan` (RESTRICT) |
| Kategori **mengelompokkan** Kendaraan | 1 : 0..* | `kendaraan.id_kategori` → `kategori` (RESTRICT) |
| Admin **mengelola** Kategori | 1 : 0..* | `kategori.id_admin` → `admin` |
| Admin **mengelola** Kendaraan | 1 : 0..* | `kendaraan.id_admin` → `admin` |
| Reservasi **dilakukan / diproses** Transaksi | 1 : 0..1 | `transaksi.id_reservasi` UNIQUE |
| Admin **memproses** Transaksi | 1 : 0..* | `transaksi.id_admin` |
| Reservasi **memiliki** Deposit | 1 : 1 | `deposit.id_reservasi` UNIQUE; dibuat bersamaan dengan reservasi |
| Admin **memproses** Deposit | 1 : 0..* | `deposit.id_admin` |
| Reservasi **memiliki** Pembayaran | 1 : 1..* | `pembayaran.id_reservasi`; pembayaran awal dibuat bersamaan dengan reservasi, tagihan `denda` bisa menyusul |
| Admin **memverifikasi** Pembayaran | 1 : 0..* | `pembayaran.id_admin` |

## 3. Method class diagram → kode (`app/models/*.php`)

| Class | Method di diagram | Implementasi | Dipakai oleh |
|---|---|---|---|
| User | `daftar()` | `User::daftar()` | `AuthController::daftar` |
| | `login(email, password)` | `User::login()` | `AuthController::login` |
| | `ubahProfile()` | `User::ubahProfile()` | `ProfilController::update`, `::dokumen` |
| | `lihatRiwayat()` | `User::lihatRiwayat()` | Reservasi Saya, Profil |
| | `logout()` | `User::logout()` | `AuthController::logout` |
| Admin | `login(email, password)` | `Admin::login()` | `AuthController::login` (peran admin) |
| | `kelolaKendaraan()` | `Admin::kelolaKendaraan()` | Admin → Kendaraan |
| | `kelolaPengguna()` | `Admin::kelolaPengguna()`, `Admin::ubahStatusAkun()` | Admin → Validasi SIM & KTP |
| | `kelolaTransaksi()` | `Admin::kelolaTransaksi()` | Admin → Serah Terima & Reservasi |
| | `logout()` | `Admin::logout()` | `AuthController::logoutAdmin` |
| Kategori | `tambahKategori()` / `ubahKategori()` / `hapusKategori()` / `tampilkanKategori()` | `Kategori::*` dengan nama yang sama | Admin → Kategori, filter katalog |
| Kendaraan | `cekKetersediaan(mulai, selesai)` | `Kendaraan::cekKetersediaan()` | API harga, checkout, `Reservasi::buat` |
| | `tambahKendaraan()` / `ubahKendaraan()` / `hapusKendaraan()` | `Kendaraan::*` dengan nama yang sama | Admin → Kendaraan |
| | `ubahStatus(status)` | `Kendaraan::ubahStatus()` | admin, serah terima (disewa ↔ tersedia/perawatan) |
| Reservasi | `hitungBiayaSewa()` | `Reservasi::hitungBiayaSewa()` | detail unit, checkout, pembuatan reservasi |
| | `ubahStatus()` | `Reservasi::ubahStatus()` | seluruh siklus status |
| Pembayaran | `unggahBukti(lokasiBukti)` | `Pembayaran::unggahBukti()` | halaman pembayaran |
| | `prosesPembayaran()` | `Pembayaran::prosesPembayaran()` | halaman pembayaran |
| | `verifikasiPembayaran()` | `Pembayaran::verifikasiPembayaran()` | Admin → Verifikasi Pembayaran |
| | `ubahStatusPembayaran(status)` | `Pembayaran::ubahStatusPembayaran()` | tolak, kedaluwarsa, batal |
| Deposit | `hitungPotongan()` | `Deposit::hitungPotongan()` | `Transaksi::catatPengembalian` |
| | `hitungPengembalian()` | `Deposit::hitungPengembalian()` | settlement, halaman deposit |
| | `prosesPengembalian()` | `Deposit::prosesPengembalian()` | tombol "Eksekusi Refund Deposit" |
| | `ubahStatusDeposit(status)` | `Deposit::ubahStatusDeposit()` | verifikasi, pembatalan |
| Transaksi | `catatPengambilan()` | `Transaksi::catatPengambilan()` | serah terima awal |
| | `catatPengembalian()` | `Transaksi::catatPengembalian()` | inspeksi pengembalian |
| | `hitungDenda()` | `Transaksi::hitungDenda()` | inspeksi + kalkulator langsung |
| | `totalBayar()` | `Transaksi::totalBayar()` | kolom `total_bayar` |

## 4. Temuan saat mencocokkan ERD dengan Class Diagram

Ada beberapa perbedaan kecil di antara kedua diagram. Keputusan yang diambil di kode:

| Temuan | Keputusan |
|---|---|
| `alamat` ada di Class Diagram User, tidak ada di ERD | Ditambahkan ke tabel `user` |
| Admin di Class Diagram tanpa `no_telepon`, di ERD ada | Mengikuti ERD (kolom ada) |
| `durasi_maks` (Class) vs `durasi_max` (ERD) | Database mengikuti ERD: `durasi_max` |
| `masaBerlaku_sim` (Class) vs `masa_berlaku_sim` (ERD) | Database mengikuti ERD |
| `merk` (Class) vs `merek` (ERD) | Database mengikuti ERD: `merek` |
| `tgl_mulai/tgl_selesai : date` (Class) vs `tanggal_mulai/tanggal_selesai` (ERD) | Mengikuti nama ERD; tipe dibuat **DATETIME** karena sewa dihitung per jam |
| Transaksi di Class Diagram tidak punya atribut `total_bayar` (hanya method) | Kolom `total_bayar` dari ERD disimpan = biaya sewa + seluruh denda |
| `rekening_deposit` hanya satu kolom, sementara desain meminta bank, nomor, dan nama pemilik | Disimpan dalam satu kolom dengan format `BANK - NOMOR - NAMA` |
| Tidak ada tabel promo/diskon | `hitungBiayaSewa()` menghitung paket harian, sisa jam, dan diskon long-trip dari konfigurasi; `biaya_sewa` menyimpan nilai bersih |
| Tidak ada tabel token reset sandi | Tautan reset ditandatangani HMAC (tidak perlu tabel tambahan) dan otomatis tidak berlaku setelah sandi diganti |

Nilai enum yang dipakai:

- `status_reservasi`: menunggu_pembayaran, menunggu_verifikasi, dikonfirmasi, berjalan, selesai, dibatalkan, kedaluwarsa
- `status_pembayaran`: menunggu_pembayaran, menunggu_verifikasi, terverifikasi, ditolak, kedaluwarsa, dibatalkan
- `status_deposit`: menunggu_pembayaran, ditahan, dikembalikan, dikembalikan_sebagian, hangus, dibatalkan
- `status_kendaraan`: tersedia, disewa, perawatan, nonaktif
- `status_akun`: menunggu_verifikasi, aktif, ditolak, nonaktif
- `kondisi_pengembalian`: baik, rusak_ringan, rusak_berat
- `jenis_sim`: A, C, A_C
- `jenis_pembayaran`: sewa_deposit, denda
- `metode_pembayaran`: qris, virtual_account, transfer_manual, gopay
