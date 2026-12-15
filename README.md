# Sistem Informasi Perpustakaan Digital (E-Library)

Admin Panel berbasis Client-Side untuk pengelolaan perpustakaan **Universitas Pamulang**.

Mata Kuliah Pemrograman Web 2 — Tugas Ke-1 (Project-Based Learning).

## Ringkasan

Aplikasi ini adalah back-office perpustakaan dengan dua mode penyimpanan:

- **Mode server** — dijalankan bersama backend Node.js di folder `server/`. Data disimpan di
  basis data **SQLite**, diakses lewat **REST API** `/api`, dan login diperiksa server dengan
  kata sandi ter-hash (scrypt) serta token sesi.
- **Mode lokal** — bila backend tidak ditemukan (misalnya demo statis di Vercel), aplikasi
  otomatis memakai mock data JavaScript yang dipersistensi ke `localStorage`.

Mode dipilih otomatis saat halaman dibuka dengan memeriksa `/api/health`. Kode halaman
sama untuk kedua mode; perbedaannya diurus `assets/js/api.js`.

Tema visual yang diterapkan adalah **Glassmorphism**, dengan mode gelap sebagai
tampilan baku dan tombol untuk beralih ke mode terang.

## Menjalankan

### Dengan backend dan basis data (disarankan)

Prasyarat: **Node.js 22.13 atau lebih baru** (memakai modul bawaan `node:sqlite`, unduh di
<https://nodejs.org>). Tidak ada paket npm yang perlu dipasang, dan basis data sudah ikut di
repositori, jadi tidak perlu memasang MySQL atau server basis data lain.

**1. Unduh proyek** — pilih salah satu:

```powershell
git clone https://github.com/omangs007/Project_Pemrograman_web_2-E-Library-.git
cd Project_Pemrograman_web_2-E-Library-
```

atau di halaman GitHub klik **Code → Download ZIP**, lalu ekstrak.

**2. Jalankan server** — pilih salah satu:

- Windows: klik dua kali `jalankan-server.bat` di akar proyek. Peramban terbuka otomatis.
- Terminal (Windows, macOS, Linux):

  ```powershell
  cd server
  npm start
  ```

**3. Buka** `http://127.0.0.1:8123/` dan masuk dengan akun demo di bawah. Hentikan server dengan
`Ctrl+C`.

Server menyajikan halaman frontend sekaligus API. Port dan lokasi basis data dapat diubah lewat
variabel lingkungan `PORT`, `HOST`, dan `DB_PATH`.

#### Berkas basis data

| Berkas | Isi |
|---|---|
| `server/data/elibrary.db` | Basis data SQLite siap pakai berisi data awal; inilah yang dibaca dan ditulis server |
| `server/db/schema.sql` | Skema tabel (DDL) |
| `server/db/elibrary.sql` | Dump lengkap (skema + seluruh data) untuk diimpor ke alat lain |

`elibrary.db` dapat dibuka dengan [DB Browser for SQLite](https://sqlitebrowser.org) untuk melihat
isi tabel. Dump `elibrary.sql` dapat diimpor dengan `sqlite3 elibrary.db < elibrary.sql` atau
menu *File → Import → Database from SQL file* di DB Browser.

Perintah pemeliharaan (jalankan di folder `server` saat server mati):

| Perintah | Fungsi |
|---|---|
| `npm run db:reset` | Membuat ulang `elibrary.db` dari data awal, dengan tanggal transaksi dihitung ulang dari hari ini |
| `npm run db:export` | Menulis ulang dump `server/db/elibrary.sql` dari isi `elibrary.db` saat ini |
| `npm test` | Menjalankan tes integrasi API |

Tanggal transaksi pada data awal dihitung relatif terhadap hari basis data dibuat. Bila proyek
diunduh jauh hari kemudian, status "terlambat" dan denda akan tampak lebih besar; jalankan
`npm run db:reset` agar data demo kembali relevan dengan tanggal hari ini. Setiap perubahan
dari aplikasi tersimpan langsung ke `elibrary.db`, sehingga Git akan menandai berkas itu berubah;
kembalikan dengan `git checkout server/data/elibrary.db` bila tidak ingin menyimpannya.

### Tanpa backend (mode lokal)

Prasyarat: akses internet saat membuka aplikasi untuk memuat Tailwind, Chart.js, dan Google Fonts dari CDN; tanpa akses tersebut, halaman tampil tanpa gaya Tailwind, grafik tidak dimuat, dan font memakai cadangan lokal.

Jalankan perintah satu baris berikut di PowerShell dari akar proyek. Node.js diperlukan untuk server statis lokal ini; tidak perlu instalasi paket npm. Perintah disalin dari `docs/superpowers/CHECKPOINT.md` bagian "Cara menjalankan aplikasi":

```powershell
node -e "const http=require('http'),fs=require('fs'),path=require('path'),url=require('url');const root=process.cwd();const MIME={'.html':'text/html','.css':'text/css','.js':'text/javascript','.json':'application/json','.svg':'image/svg+xml','.md':'text/plain'};http.createServer((req,res)=>{let p=decodeURIComponent(url.parse(req.url).pathname);if(p.endsWith('/'))p+='index.html';const f=path.join(root,p);if(!f.startsWith(root)){res.writeHead(403);return res.end();}fs.readFile(f,(e,d)=>{if(e){res.writeHead(404);return res.end('404');}res.writeHead(200,{'Content-Type':MIME[path.extname(f)]||'application/octet-stream'});res.end(d);});}).listen(8123,'127.0.0.1',()=>console.log('http://127.0.0.1:8123'));"
```

Lalu buka `http://127.0.0.1:8123/index.html`.

### Akun demo

| Peran | Surel | Kata Sandi |
|---|---|---|
| Administrator | `admin@unpam.ac.id` | `admin123` |
| Pustakawan | `siti@unpam.ac.id` | `admin123` |

## Halaman

| Halaman | Berkas | Isi |
|---|---|---|
| Login | `index.html` | Masuk admin dengan validasi surel dan kata sandi |
| Dashboard | `pages/dashboard.html` | Empat kartu statistik, dua grafik, tiga panel ringkasan |
| Data Buku | `pages/data-buku.html` | Tabel koleksi dengan cari, saring, urut, dan hapus |
| Data Anggota | `pages/data-anggota.html` | Tabel keanggotaan dengan modal tambah dan ubah |
| Peminjaman | `pages/peminjaman.html` | Sirkulasi pinjam dan kembali, denda dihitung otomatis |
| Form Buku | `pages/form-buku.html` | Tambah dan ubah buku dengan validasi serta pratinjau sampul |
| Laporan | `pages/laporan.html` | Rekap periode, grafik, dan keluaran siap cetak |

Ada tujuh halaman pengguna pada tabel di atas: login di akar dan enam halaman fitur di `pages/`.

| Berkas pendukung | Fungsi |
|---|---|
| `pages/layout.html` | Template master Milestone 2 untuk kerangka halaman |

Pengembalian memakai halaman Peminjaman yang memiliki tab Peminjaman Aktif dan Riwayat.
Pengaturan berupa modal profil, tema, dan reset data demo yang dibuka melalui event
`bukapengaturan` dan ditangani `assets/js/page-pengaturan.js`.

## Teknologi

- HTML5 semantik
- Tailwind CSS 3 (Play CDN) untuk layout dan spacing
- CSS3 kustom untuk seluruh komponen, permukaan glass, dan stylesheet cetak
- JavaScript ES6+ tanpa framework
- Chart.js 4.4.1 untuk grafik
- `localStorage` untuk persistensi mode lokal
- Backend: Node.js (modul bawaan `node:http`, `node:sqlite`, `node:crypto`) tanpa framework dan tanpa dependensi npm
- Basis data: SQLite dengan foreign key, constraint CHECK, dan transaksi

## Struktur Proyek

```
├── index.html              Halaman login admin
├── jalankan-server.bat     Peluncur backend sekali klik untuk Windows
├── docs/
│   ├── perancangan.md      Dokumentasi Milestone 1
│   ├── wireframe.html      Wireframe Low-to-Mid Fidelity dan user flow
│   └── design-system.html  Style guide hidup
├── assets/
│   ├── css/style.css       Token tema dan seluruh komponen
│   ├── js/                 config, data, store, ui, table, layout, page-*
│   └── img/
├── pages/                  Enam halaman fitur + layout.html (template master Milestone 2)
├── server/                 Backend REST API dan basis data SQLite
│   ├── index.js            Titik masuk server (npm start)
│   ├── app.js              Router API, autentikasi, dan penyaji berkas statis
│   ├── data/elibrary.db    Basis data SQLite siap pakai
│   ├── db/schema.sql       Skema basis data (DDL)
│   ├── db/elibrary.sql     Dump SQL lengkap (skema + data)
│   ├── lib/db.js           Koneksi, seed, transaksi, dan pemetaan kolom
│   ├── lib/layanan.js      Validasi dan aturan bisnis sirkulasi
│   ├── lib/auth.js         Hash kata sandi dan token sesi
│   ├── lib/frontend.js     Memuat seed dan rumus dari assets/js agar tidak ganda
│   ├── reset-db.js         Membuat ulang basis data dari seed
│   ├── export-db.js        Mengekspor basis data ke dump SQL
│   └── test/api.test.js    Tes integrasi API (node:test)
└── tests/runner.html       Pengujian logika, buka di peramban
```

### Modul JavaScript

| Berkas | Tanggung jawab |
|---|---|
| `assets/js/config.js` | Konfigurasi token Tailwind |
| `assets/js/data.js` | Seed data demo |
| `assets/js/store.js` | Cache data, CRUD mode lokal, dan aturan sirkulasi |
| `assets/js/api.js` | Deteksi backend, klien REST API, dan operasi tulis untuk kedua mode |
| `assets/js/ui.js` | Modal, toast, validasi, format tampilan, serta daftar pilihan dan kalender kustom |
| `assets/js/table.js` | DataTable: cari, saring, urut, dan paginasi |
| `assets/js/layout.js` | Sidebar, navigasi, tema, dan sesi |
| `assets/js/page-login.js` | Validasi akun demo dan masuk |
| `assets/js/page-dashboard.js` | Statistik dan grafik dashboard |
| `assets/js/page-buku.js` | Daftar koleksi dan aksi buku |
| `assets/js/page-anggota.js` | Daftar serta modal tambah dan ubah anggota |
| `assets/js/page-peminjaman.js` | Pinjam, kembali, dan denda |
| `assets/js/page-form-buku.js` | Form tambah dan ubah serta pratinjau sampul |
| `assets/js/page-laporan.js` | Rekap periode, grafik, dan cetak |
| `assets/js/page-pengaturan.js` | Modal Pengaturan melalui event bukapengaturan |

## Backend dan basis data

### Skema

Tabel mengikuti ER-D di [Perancangan](docs/perancangan.md): `petugas`, `kategori`, `buku`,
`anggota`, `peminjaman`, `detail_peminjaman`, dan `denda`, ditambah `tren_bulanan` untuk grafik,
`urutan_id` agar ID yang dihapus tidak dipakai ulang, dan `sesi` untuk token login. ISBN dan NIM
unik, stok dijaga constraint `0 ≤ jumlah_tersedia ≤ jumlah_total`, dan setiap transaksi
pinjam/kembali berjalan dalam satu transaksi basis data. Skema lengkap ada di
`server/db/schema.sql`.

### Endpoint

Seluruh endpoint selain `/api/health` dan `/api/auth/login` memerlukan header
`Authorization: Bearer <token>`. Badan permintaan dan respons berformat JSON; galat dikirim
sebagai `{ "galat": "pesan", "field": "namaField" }`.

| Metode | Endpoint | Fungsi |
|---|---|---|
| GET | `/api/health` | Status server |
| POST | `/api/auth/login` | Masuk dengan `{ email, sandi }`, mengembalikan token |
| POST | `/api/auth/logout` | Mencabut token |
| GET | `/api/auth/me` | Petugas pemilik token |
| GET | `/api/db` | Seluruh data dalam satu snapshot |
| GET | `/api/statistik` | Angka ringkasan dashboard |
| GET | `/api/laporan?dari=&sampai=` | Rekap transaksi per periode |
| GET | `/api/kategori`, `/api/petugas`, `/api/tren` | Data referensi |
| GET, POST | `/api/buku` | Daftar (`?q=`, `?kategori=`) dan tambah buku |
| GET, PUT, DELETE | `/api/buku/:id` | Detail, ubah, dan hapus buku |
| GET, POST | `/api/anggota` | Daftar (`?q=`, `?status=`) dan tambah anggota |
| GET, PUT, DELETE | `/api/anggota/:id` | Detail, ubah, dan hapus anggota |
| GET, POST | `/api/peminjaman` | Daftar (`?status=aktif|riwayat`) dan catat peminjaman |
| GET | `/api/peminjaman/:id` | Detail transaksi |
| POST | `/api/peminjaman/:id/kembali` | Proses pengembalian dan hitung denda |
| GET | `/api/denda` | Daftar denda |
| POST | `/api/denda/:id/bayar` | Tandai denda lunas |
| POST | `/api/reset` | Kembalikan data awal (khusus Administrator) |

Server memvalidasi ulang seluruh masukan dengan aturan yang sama seperti form di frontend,
sehingga API tetap aman walau dipanggil tanpa melalui halaman. Seed data dan rumus sirkulasi
(masa pinjam, jatuh tempo, denda) dibaca langsung dari `assets/js/data.js` dan
`assets/js/store.js`, jadi frontend dan backend tidak pernah berselisih.

## Data dan aturan bisnis

- Masa pinjam **7 hari**, denda **Rp1.000 per hari terlambat**, maksimal **3 buku per anggota** yang masih dipinjam.
- Kunci `localStorage`: `elibrary.db.v1` untuk data, `elibrary.session` untuk sesi, dan `elibrary.theme` untuk tema.
- ID memakai prefiks buku `BK`, anggota `AG`, kategori `KT`, peminjaman `PJ`, detail `DT`, denda `DN`, petugas `PT`, dengan nomor urut tiga digit (misalnya `BK001`).
- Mode server: login diperiksa backend dan data disimpan di `server/data/elibrary.db`; sesi berlaku 8 jam.
- Mode lokal: login merupakan simulasi client-side, dan data disimpan pada peramban yang digunakan.

Dokumentasi Milestone 1 tersedia di [Perancangan](docs/perancangan.md).
[Wireframe dan user flow](docs/wireframe.html) memuat rancangan Low-to-Mid Fidelity ketujuh layar.
[Design system hidup](docs/design-system.html) menampilkan token dan komponen.

## Pengujian

Tes integrasi backend (52 tes: autentikasi, validasi, CRUD, aturan sirkulasi, denda, laporan,
reset, dan keamanan berkas statis) dijalankan dengan basis data di memori:

```powershell
cd server
npm test
```

Buka `http://127.0.0.1:8123/tests/runner.html`. Runner memakai penyimpanan memori yang terisolasi dan tidak memengaruhi data aplikasi di localStorage. Suite utama berisi 60 tes yang menguji logika murni —
CRUD store, perhitungan denda, penyaringan tabel, dan validator — tanpa dependensi
apa pun. Seluruh tes harus berwarna hijau.

Dua harness tambahan dijalankan dari akar proyek:

```powershell
node tests/page-peminjaman.check.cjs
node tests/page-form-buku.check.cjs
node tests/review-akhir.check.cjs
```

Harness peminjaman memuat 6 pemeriksaan, harness form buku 5 pemeriksaan, dan harness review akhir 12 pemeriksaan.
Jumlah cakupan ini tidak menggantikan pemeriksaan hasil eksekusi masing-masing suite.

## Catatan

`cdn.tailwindcss.com` menampilkan peringatan "not for production" di console peramban.
Peringatan tersebut disengaja: Play CDN dipilih agar proyek dapat dijalankan dan
dikumpulkan tanpa proses build maupun paket npm; Node.js di atas hanya melayani berkas statis.

## Demo

- **Repositori:** <https://github.com/omangs007/Project_Pemrograman_web_2-E-Library->
- **Demo langsung:** <https://project-pemrograman-web-2-e-library.vercel.app>

Kedua tautan di atas sudah aktif. Demo di-deploy dari cabang `master` sebagai situs statis tanpa proses build, dan setiap push ke `master` memicu deploy ulang otomatis. Demo Vercel hanya menyajikan berkas statis, sehingga berjalan dalam mode lokal (`localStorage`); backend dan basis data dijalankan secara lokal dengan `npm start`.
