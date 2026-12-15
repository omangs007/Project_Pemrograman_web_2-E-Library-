-- Dump basis data E-Library Universitas Pamulang
-- Dibuat 2026-12-15T13:45:06.132Z oleh server/export-db.js
-- Kata sandi petugas tersimpan sebagai hash scrypt; sandi demo: admin123

BEGIN TRANSACTION;
-- Skema basis data E-Library Universitas Pamulang (SQLite).
-- Nama tabel dan kolom mengikuti ER-D di docs/perancangan.md.
-- Seluruh pernyataan idempoten sehingga aman dijalankan setiap server menyala.


CREATE TABLE IF NOT EXISTS petugas (
  id_petugas  TEXT PRIMARY KEY,
  nama        TEXT NOT NULL,
  username    TEXT NOT NULL UNIQUE,
  email       TEXT NOT NULL UNIQUE COLLATE NOCASE,
  role        TEXT NOT NULL CHECK (role IN ('Administrator', 'Pustakawan')),
  kata_sandi  TEXT NOT NULL            -- scrypt: "salt:hash" dalam heksadesimal
);

CREATE TABLE IF NOT EXISTS kategori (
  id_kategori   TEXT PRIMARY KEY,
  nama_kategori TEXT NOT NULL,
  kode_ddc      TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS buku (
  id_buku         TEXT PRIMARY KEY,
  isbn            TEXT NOT NULL UNIQUE,
  judul           TEXT NOT NULL,
  pengarang       TEXT NOT NULL,
  penerbit        TEXT NOT NULL,
  tahun_terbit    INTEGER NOT NULL,
  id_kategori     TEXT NOT NULL REFERENCES kategori (id_kategori),
  jumlah_total    INTEGER NOT NULL CHECK (jumlah_total >= 1),
  jumlah_tersedia INTEGER NOT NULL CHECK (jumlah_tersedia >= 0 AND jumlah_tersedia <= jumlah_total),
  lokasi_rak      TEXT NOT NULL,
  cover           TEXT NOT NULL DEFAULT '',
  sinopsis        TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS anggota (
  id_anggota TEXT PRIMARY KEY,
  nim        TEXT NOT NULL UNIQUE,
  nama       TEXT NOT NULL,
  email      TEXT NOT NULL,
  telepon    TEXT NOT NULL,
  jurusan    TEXT NOT NULL,
  angkatan   INTEGER NOT NULL,
  tgl_daftar TEXT NOT NULL,             -- ISO YYYY-MM-DD
  status     TEXT NOT NULL CHECK (status IN ('Aktif', 'Nonaktif', 'Diblokir'))
);

CREATE TABLE IF NOT EXISTS peminjaman (
  id_pinjam       TEXT PRIMARY KEY,
  id_anggota      TEXT NOT NULL REFERENCES anggota (id_anggota),
  id_petugas      TEXT NOT NULL REFERENCES petugas (id_petugas),
  tgl_pinjam      TEXT NOT NULL,
  tgl_jatuh_tempo TEXT NOT NULL,
  tgl_kembali     TEXT,
  status          TEXT NOT NULL CHECK (status IN ('Dipinjam', 'Dikembalikan'))
);

CREATE TABLE IF NOT EXISTS detail_peminjaman (
  id_detail       TEXT PRIMARY KEY,
  id_pinjam       TEXT NOT NULL REFERENCES peminjaman (id_pinjam) ON DELETE CASCADE,
  id_buku         TEXT NOT NULL REFERENCES buku (id_buku),
  kondisi_kembali TEXT
);

CREATE TABLE IF NOT EXISTS denda (
  id_denda       TEXT PRIMARY KEY,
  id_pinjam      TEXT NOT NULL UNIQUE REFERENCES peminjaman (id_pinjam) ON DELETE CASCADE,
  hari_terlambat INTEGER NOT NULL CHECK (hari_terlambat > 0),
  nominal        INTEGER NOT NULL CHECK (nominal >= 0),
  status_bayar   TEXT NOT NULL CHECK (status_bayar IN ('Lunas', 'Belum Lunas'))
);

-- Rekap 12 bulan untuk grafik dashboard. urutan 0 = bulan tertua.
CREATE TABLE IF NOT EXISTS tren_bulanan (
  urutan       INTEGER PRIMARY KEY,
  bulan        TEXT NOT NULL,
  peminjaman   INTEGER NOT NULL,
  pengembalian INTEGER NOT NULL
);

-- Nomor urut tertinggi per prefiks ID agar ID yang dihapus tidak dipakai ulang.
CREATE TABLE IF NOT EXISTS urutan_id (
  prefiks TEXT PRIMARY KEY,
  nilai   INTEGER NOT NULL
);

-- Sesi login. Yang disimpan hanya hash SHA-256 dari token, bukan tokennya.
CREATE TABLE IF NOT EXISTS sesi (
  hash_token  TEXT PRIMARY KEY,
  id_petugas  TEXT NOT NULL REFERENCES petugas (id_petugas) ON DELETE CASCADE,
  kedaluwarsa INTEGER NOT NULL           -- epoch milidetik
);

CREATE INDEX IF NOT EXISTS idx_peminjaman_anggota ON peminjaman (id_anggota);
CREATE INDEX IF NOT EXISTS idx_detail_pinjam      ON detail_peminjaman (id_pinjam);
CREATE INDEX IF NOT EXISTS idx_detail_buku        ON detail_peminjaman (id_buku);
CREATE INDEX IF NOT EXISTS idx_buku_kategori      ON buku (id_kategori);

-- petugas (2 baris)
INSERT INTO petugas (id_petugas, nama, username, email, role, kata_sandi) VALUES ('PT001', 'Abdul Rachman', 'admin', 'admin@unpam.ac.id', 'Administrator', '31d005846473acecadba757f561801c9:164921ae941feac6716374c1bb1090a901d5c16107faf5fb1a239c948227c5980e4b1853c3ff62fca4a2d15499fee2f4d6518641625d82faae3bdd6bbcfcfd12');
INSERT INTO petugas (id_petugas, nama, username, email, role, kata_sandi) VALUES ('PT002', 'Siti Nurhaliza', 'pustakawan', 'siti@unpam.ac.id', 'Pustakawan', '103a265cc88d48405409e7ea26b8e7f6:c929ffa3880470a716a004ed5b0ab85d1e6f1fe70b8f5bdc5916342fd01b9f8961303a5f37da9a288cb1ff042bae156e266075b93a1c32310211b1e923465c43');

-- kategori (8 baris)
INSERT INTO kategori (id_kategori, nama_kategori, kode_ddc) VALUES ('KT001', 'Karya Umum', '000');
INSERT INTO kategori (id_kategori, nama_kategori, kode_ddc) VALUES ('KT002', 'Filsafat', '100');
INSERT INTO kategori (id_kategori, nama_kategori, kode_ddc) VALUES ('KT003', 'Agama', '200');
INSERT INTO kategori (id_kategori, nama_kategori, kode_ddc) VALUES ('KT004', 'Ilmu Sosial', '300');
INSERT INTO kategori (id_kategori, nama_kategori, kode_ddc) VALUES ('KT005', 'Bahasa', '400');
INSERT INTO kategori (id_kategori, nama_kategori, kode_ddc) VALUES ('KT006', 'Sains Murni', '500');
INSERT INTO kategori (id_kategori, nama_kategori, kode_ddc) VALUES ('KT007', 'Teknologi', '600');
INSERT INTO kategori (id_kategori, nama_kategori, kode_ddc) VALUES ('KT008', 'Seni & Sastra', '700');

-- buku (24 baris)
INSERT INTO buku (id_buku, isbn, judul, pengarang, penerbit, tahun_terbit, id_kategori, jumlah_total, jumlah_tersedia, lokasi_rak, cover, sinopsis) VALUES ('BK001', '9786020332123', 'Algoritma dan Struktur Data', 'Rinaldi Munir', 'Informatika', 2021, 'KT007', 6, 5, 'R-07-A', '', '');
INSERT INTO buku (id_buku, isbn, judul, pengarang, penerbit, tahun_terbit, id_kategori, jumlah_total, jumlah_tersedia, lokasi_rak, cover, sinopsis) VALUES ('BK002', '9789792248470', 'Basis Data Relasional', 'Fathansyah', 'Informatika', 2020, 'KT007', 5, 5, 'R-07-A', '', '');
INSERT INTO buku (id_buku, isbn, judul, pengarang, penerbit, tahun_terbit, id_kategori, jumlah_total, jumlah_tersedia, lokasi_rak, cover, sinopsis) VALUES ('BK003', '9786020634562', 'Pemrograman Web Modern', 'Betha Sidik', 'Informatika', 2022, 'KT007', 8, 7, 'R-07-B', '', '');
INSERT INTO buku (id_buku, isbn, judul, pengarang, penerbit, tahun_terbit, id_kategori, jumlah_total, jumlah_tersedia, lokasi_rak, cover, sinopsis) VALUES ('BK004', '9789794338872', 'Jaringan Komputer Dasar', 'Iwan Sofana', 'Informatika', 2019, 'KT007', 4, 4, 'R-07-B', '', '');
INSERT INTO buku (id_buku, isbn, judul, pengarang, penerbit, tahun_terbit, id_kategori, jumlah_total, jumlah_tersedia, lokasi_rak, cover, sinopsis) VALUES ('BK005', '9786230012345', 'Kecerdasan Buatan Terapan', 'Suyanto', 'Informatika', 2023, 'KT007', 3, 2, 'R-07-C', '', '');
INSERT INTO buku (id_buku, isbn, judul, pengarang, penerbit, tahun_terbit, id_kategori, jumlah_total, jumlah_tersedia, lokasi_rak, cover, sinopsis) VALUES ('BK006', '9789791234567', 'Rekayasa Perangkat Lunak', 'Rosa A. S.', 'Informatika', 2021, 'KT007', 5, 4, 'R-07-C', '', '');
INSERT INTO buku (id_buku, isbn, judul, pengarang, penerbit, tahun_terbit, id_kategori, jumlah_total, jumlah_tersedia, lokasi_rak, cover, sinopsis) VALUES ('BK007', '9786020385471', 'Kalkulus Dasar', 'Edwin J. Purcell', 'Erlangga', 2018, 'KT006', 7, 6, 'R-05-A', '', '');
INSERT INTO buku (id_buku, isbn, judul, pengarang, penerbit, tahun_terbit, id_kategori, jumlah_total, jumlah_tersedia, lokasi_rak, cover, sinopsis) VALUES ('BK008', '9789790335486', 'Fisika untuk Universitas', 'Halliday & Resnick', 'Erlangga', 2020, 'KT006', 4, 4, 'R-05-A', '', '');
INSERT INTO buku (id_buku, isbn, judul, pengarang, penerbit, tahun_terbit, id_kategori, jumlah_total, jumlah_tersedia, lokasi_rak, cover, sinopsis) VALUES ('BK009', '9786020451237', 'Kimia Organik Dasar', 'Hardjono Sastrohamidjojo', 'UGM Press', 2017, 'KT006', 3, 3, 'R-05-B', '', '');
INSERT INTO buku (id_buku, isbn, judul, pengarang, penerbit, tahun_terbit, id_kategori, jumlah_total, jumlah_tersedia, lokasi_rak, cover, sinopsis) VALUES ('BK010', '9789794613542', 'Statistika Terapan', 'Sugiyono', 'Alfabeta', 2022, 'KT006', 6, 5, 'R-05-B', '', '');
INSERT INTO buku (id_buku, isbn, judul, pengarang, penerbit, tahun_terbit, id_kategori, jumlah_total, jumlah_tersedia, lokasi_rak, cover, sinopsis) VALUES ('BK011', '9786024225551', 'Pengantar Ilmu Ekonomi', 'Sadono Sukirno', 'Rajawali Pers', 2019, 'KT004', 8, 7, 'R-03-A', '', '');
INSERT INTO buku (id_buku, isbn, judul, pengarang, penerbit, tahun_terbit, id_kategori, jumlah_total, jumlah_tersedia, lokasi_rak, cover, sinopsis) VALUES ('BK012', '9789790767829', 'Manajemen Sumber Daya Manusia', 'Malayu Hasibuan', 'Bumi Aksara', 2021, 'KT004', 5, 5, 'R-03-A', '', '');
INSERT INTO buku (id_buku, isbn, judul, pengarang, penerbit, tahun_terbit, id_kategori, jumlah_total, jumlah_tersedia, lokasi_rak, cover, sinopsis) VALUES ('BK013', '9786020629934', 'Sosiologi Perubahan Sosial', 'Soerjono Soekanto', 'Rajawali Pers', 2018, 'KT004', 4, 4, 'R-03-B', '', '');
INSERT INTO buku (id_buku, isbn, judul, pengarang, penerbit, tahun_terbit, id_kategori, jumlah_total, jumlah_tersedia, lokasi_rak, cover, sinopsis) VALUES ('BK014', '9789794611234', 'Pengantar Hukum Indonesia', 'Titik Triwulan', 'Kencana', 2020, 'KT004', 3, 2, 'R-03-B', '', '');
INSERT INTO buku (id_buku, isbn, judul, pengarang, penerbit, tahun_terbit, id_kategori, jumlah_total, jumlah_tersedia, lokasi_rak, cover, sinopsis) VALUES ('BK015', '9786020332789', 'Tata Bahasa Indonesia Baku', 'Gorys Keraf', 'Gramedia', 2016, 'KT005', 6, 6, 'R-04-A', '', '');
INSERT INTO buku (id_buku, isbn, judul, pengarang, penerbit, tahun_terbit, id_kategori, jumlah_total, jumlah_tersedia, lokasi_rak, cover, sinopsis) VALUES ('BK016', '9780194738767', 'Academic English for Students', 'Michael Swan', 'Oxford', 2021, 'KT005', 5, 4, 'R-04-A', '', '');
INSERT INTO buku (id_buku, isbn, judul, pengarang, penerbit, tahun_terbit, id_kategori, jumlah_total, jumlah_tersedia, lokasi_rak, cover, sinopsis) VALUES ('BK017', '9786020332451', 'Filsafat Ilmu Pengetahuan', 'Jujun S. Suriasumantri', 'Pustaka Sinar Harapan', 2015, 'KT002', 3, 3, 'R-01-A', '', '');
INSERT INTO buku (id_buku, isbn, judul, pengarang, penerbit, tahun_terbit, id_kategori, jumlah_total, jumlah_tersedia, lokasi_rak, cover, sinopsis) VALUES ('BK018', '9789794336677', 'Logika dan Penalaran Kritis', 'Alex Lanur', 'Kanisius', 2017, 'KT002', 2, 2, 'R-01-A', '', '');
INSERT INTO buku (id_buku, isbn, judul, pengarang, penerbit, tahun_terbit, id_kategori, jumlah_total, jumlah_tersedia, lokasi_rak, cover, sinopsis) VALUES ('BK019', '9786024881122', 'Pendidikan Agama dan Karakter', 'Abdul Majid', 'Remaja Rosdakarya', 2019, 'KT003', 5, 5, 'R-02-A', '', '');
INSERT INTO buku (id_buku, isbn, judul, pengarang, penerbit, tahun_terbit, id_kategori, jumlah_total, jumlah_tersedia, lokasi_rak, cover, sinopsis) VALUES ('BK020', '9789793067889', 'Sejarah Peradaban Dunia', 'Badri Yatim', 'Rajawali Pers', 2018, 'KT003', 4, 4, 'R-02-A', '', '');
INSERT INTO buku (id_buku, isbn, judul, pengarang, penerbit, tahun_terbit, id_kategori, jumlah_total, jumlah_tersedia, lokasi_rak, cover, sinopsis) VALUES ('BK021', '9786020385129', 'Bumi Manusia', 'Pramoedya Ananta Toer', 'Lentera Dipantara', 2011, 'KT008', 9, 8, 'R-08-A', '', '');
INSERT INTO buku (id_buku, isbn, judul, pengarang, penerbit, tahun_terbit, id_kategori, jumlah_total, jumlah_tersedia, lokasi_rak, cover, sinopsis) VALUES ('BK022', '9789794338833', 'Laskar Pelangi', 'Andrea Hirata', 'Bentang Pustaka', 2008, 'KT008', 7, 6, 'R-08-A', '', '');
INSERT INTO buku (id_buku, isbn, judul, pengarang, penerbit, tahun_terbit, id_kategori, jumlah_total, jumlah_tersedia, lokasi_rak, cover, sinopsis) VALUES ('BK023', '9786020332000', 'Sejarah Seni Rupa Indonesia', 'Agus Sachari', 'Erlangga', 2016, 'KT008', 3, 3, 'R-08-B', '', '');
INSERT INTO buku (id_buku, isbn, judul, pengarang, penerbit, tahun_terbit, id_kategori, jumlah_total, jumlah_tersedia, lokasi_rak, cover, sinopsis) VALUES ('BK024', '9789792201234', 'Ensiklopedia Umum Nusantara', 'Tim Redaksi', 'Balai Pustaka', 2014, 'KT001', 2, 2, 'R-00-A', '', '');

-- anggota (18 baris)
INSERT INTO anggota (id_anggota, nim, nama, email, telepon, jurusan, angkatan, tgl_daftar, status) VALUES ('AG001', '211011400101', 'Bagas Prasetyo', 'bagas.prasetyo@student.unpam.ac.id', '081234567890', 'Teknik Informatika', 2021, '2025-11-10', 'Aktif');
INSERT INTO anggota (id_anggota, nim, nama, email, telepon, jurusan, angkatan, tgl_daftar, status) VALUES ('AG002', '211011400102', 'Dewi Anggraini', 'dewi.anggraini@student.unpam.ac.id', '081234568027', 'Teknik Informatika', 2021, '2025-11-23', 'Aktif');
INSERT INTO anggota (id_anggota, nim, nama, email, telepon, jurusan, angkatan, tgl_daftar, status) VALUES ('AG003', '221011400203', 'Rizki Ramadhan', 'rizki.ramadhan@student.unpam.ac.id', '081234568164', 'Teknik Informatika', 2022, '2025-12-06', 'Aktif');
INSERT INTO anggota (id_anggota, nim, nama, email, telepon, jurusan, angkatan, tgl_daftar, status) VALUES ('AG004', '221011400204', 'Nabila Syifa', 'nabila.syifa@student.unpam.ac.id', '081234568301', 'Manajemen', 2022, '2025-12-19', 'Aktif');
INSERT INTO anggota (id_anggota, nim, nama, email, telepon, jurusan, angkatan, tgl_daftar, status) VALUES ('AG005', '201011400305', 'Fajar Nugroho', 'fajar.nugroho@student.unpam.ac.id', '081234568438', 'Manajemen', 2020, '2026-01-01', 'Nonaktif');
INSERT INTO anggota (id_anggota, nim, nama, email, telepon, jurusan, angkatan, tgl_daftar, status) VALUES ('AG006', '231011400306', 'Salsabila Putri', 'salsabila.putri@student.unpam.ac.id', '081234568575', 'Akuntansi', 2023, '2026-01-14', 'Aktif');
INSERT INTO anggota (id_anggota, nim, nama, email, telepon, jurusan, angkatan, tgl_daftar, status) VALUES ('AG007', '221011400207', 'Andi Kurniawan', 'andi.kurniawan@student.unpam.ac.id', '081234568712', 'Akuntansi', 2022, '2026-01-27', 'Aktif');
INSERT INTO anggota (id_anggota, nim, nama, email, telepon, jurusan, angkatan, tgl_daftar, status) VALUES ('AG008', '211011400108', 'Maulana Hakim', 'maulana.hakim@student.unpam.ac.id', '081234568849', 'Ilmu Hukum', 2021, '2026-02-09', 'Diblokir');
INSERT INTO anggota (id_anggota, nim, nama, email, telepon, jurusan, angkatan, tgl_daftar, status) VALUES ('AG009', '231011400309', 'Citra Amelia', 'citra.amelia@student.unpam.ac.id', '081234568986', 'Ilmu Hukum', 2023, '2026-02-22', 'Aktif');
INSERT INTO anggota (id_anggota, nim, nama, email, telepon, jurusan, angkatan, tgl_daftar, status) VALUES ('AG010', '201011400310', 'Yoga Pratama', 'yoga.pratama@student.unpam.ac.id', '081234569123', 'Sastra Inggris', 2020, '2026-03-07', 'Aktif');
INSERT INTO anggota (id_anggota, nim, nama, email, telepon, jurusan, angkatan, tgl_daftar, status) VALUES ('AG011', '221011400211', 'Intan Permata', 'intan.permata@student.unpam.ac.id', '081234569260', 'Sastra Inggris', 2022, '2026-03-20', 'Aktif');
INSERT INTO anggota (id_anggota, nim, nama, email, telepon, jurusan, angkatan, tgl_daftar, status) VALUES ('AG012', '231011400312', 'Hendra Wijaya', 'hendra.wijaya@student.unpam.ac.id', '081234569397', 'Teknik Industri', 2023, '2026-04-02', 'Aktif');
INSERT INTO anggota (id_anggota, nim, nama, email, telepon, jurusan, angkatan, tgl_daftar, status) VALUES ('AG013', '211011400113', 'Larasati Ayu', 'larasati.ayu@student.unpam.ac.id', '081234569534', 'Teknik Industri', 2021, '2026-04-15', 'Aktif');
INSERT INTO anggota (id_anggota, nim, nama, email, telepon, jurusan, angkatan, tgl_daftar, status) VALUES ('AG014', '221011400214', 'Dimas Aryo', 'dimas.aryo@student.unpam.ac.id', '081234569671', 'Teknik Informatika', 2022, '2026-04-28', 'Aktif');
INSERT INTO anggota (id_anggota, nim, nama, email, telepon, jurusan, angkatan, tgl_daftar, status) VALUES ('AG015', '231011400315', 'Putri Maharani', 'putri.maharani@student.unpam.ac.id', '081234569808', 'Manajemen', 2023, '2026-05-11', 'Aktif');
INSERT INTO anggota (id_anggota, nim, nama, email, telepon, jurusan, angkatan, tgl_daftar, status) VALUES ('AG016', '201011400316', 'Reza Firmansyah', 'reza.firmansyah@student.unpam.ac.id', '081234569945', 'Akuntansi', 2020, '2026-05-24', 'Nonaktif');
INSERT INTO anggota (id_anggota, nim, nama, email, telepon, jurusan, angkatan, tgl_daftar, status) VALUES ('AG017', '221011400217', 'Alya Rahmadani', 'alya.rahmadani@student.unpam.ac.id', '081234570082', 'Ilmu Hukum', 2022, '2026-06-06', 'Aktif');
INSERT INTO anggota (id_anggota, nim, nama, email, telepon, jurusan, angkatan, tgl_daftar, status) VALUES ('AG018', '231011400318', 'Galih Saputra', 'galih.saputra@student.unpam.ac.id', '081234570219', 'Teknik Industri', 2023, '2026-06-19', 'Aktif');

-- peminjaman (20 baris)
INSERT INTO peminjaman (id_pinjam, id_anggota, id_petugas, tgl_pinjam, tgl_jatuh_tempo, tgl_kembali, status) VALUES ('PJ001', 'AG001', 'PT001', '2026-12-12', '2026-12-19', NULL, 'Dipinjam');
INSERT INTO peminjaman (id_pinjam, id_anggota, id_petugas, tgl_pinjam, tgl_jatuh_tempo, tgl_kembali, status) VALUES ('PJ002', 'AG002', 'PT002', '2026-12-08', '2026-12-15', NULL, 'Dipinjam');
INSERT INTO peminjaman (id_pinjam, id_anggota, id_petugas, tgl_pinjam, tgl_jatuh_tempo, tgl_kembali, status) VALUES ('PJ003', 'AG003', 'PT001', '2026-12-03', '2026-12-10', NULL, 'Dipinjam');
INSERT INTO peminjaman (id_pinjam, id_anggota, id_petugas, tgl_pinjam, tgl_jatuh_tempo, tgl_kembali, status) VALUES ('PJ004', 'AG004', 'PT002', '2026-12-09', '2026-12-16', NULL, 'Dipinjam');
INSERT INTO peminjaman (id_pinjam, id_anggota, id_petugas, tgl_pinjam, tgl_jatuh_tempo, tgl_kembali, status) VALUES ('PJ005', 'AG006', 'PT001', '2026-12-14', '2026-12-21', NULL, 'Dipinjam');
INSERT INTO peminjaman (id_pinjam, id_anggota, id_petugas, tgl_pinjam, tgl_jatuh_tempo, tgl_kembali, status) VALUES ('PJ006', 'AG007', 'PT002', '2026-11-30', '2026-12-07', NULL, 'Dipinjam');
INSERT INTO peminjaman (id_pinjam, id_anggota, id_petugas, tgl_pinjam, tgl_jatuh_tempo, tgl_kembali, status) VALUES ('PJ007', 'AG009', 'PT001', '2026-12-10', '2026-12-17', NULL, 'Dipinjam');
INSERT INTO peminjaman (id_pinjam, id_anggota, id_petugas, tgl_pinjam, tgl_jatuh_tempo, tgl_kembali, status) VALUES ('PJ008', 'AG010', 'PT002', '2026-12-06', '2026-12-13', NULL, 'Dipinjam');
INSERT INTO peminjaman (id_pinjam, id_anggota, id_petugas, tgl_pinjam, tgl_jatuh_tempo, tgl_kembali, status) VALUES ('PJ009', 'AG011', 'PT001', '2026-12-13', '2026-12-20', NULL, 'Dipinjam');
INSERT INTO peminjaman (id_pinjam, id_anggota, id_petugas, tgl_pinjam, tgl_jatuh_tempo, tgl_kembali, status) VALUES ('PJ010', 'AG012', 'PT002', '2026-11-25', '2026-12-02', NULL, 'Dipinjam');
INSERT INTO peminjaman (id_pinjam, id_anggota, id_petugas, tgl_pinjam, tgl_jatuh_tempo, tgl_kembali, status) VALUES ('PJ011', 'AG013', 'PT001', '2026-12-11', '2026-12-18', NULL, 'Dipinjam');
INSERT INTO peminjaman (id_pinjam, id_anggota, id_petugas, tgl_pinjam, tgl_jatuh_tempo, tgl_kembali, status) VALUES ('PJ012', 'AG014', 'PT002', '2026-11-15', '2026-11-22', '2026-11-20', 'Dikembalikan');
INSERT INTO peminjaman (id_pinjam, id_anggota, id_petugas, tgl_pinjam, tgl_jatuh_tempo, tgl_kembali, status) VALUES ('PJ013', 'AG015', 'PT001', '2026-11-17', '2026-11-24', '2026-11-23', 'Dikembalikan');
INSERT INTO peminjaman (id_pinjam, id_anggota, id_petugas, tgl_pinjam, tgl_jatuh_tempo, tgl_kembali, status) VALUES ('PJ014', 'AG017', 'PT002', '2026-10-31', '2026-11-07', '2026-11-09', 'Dikembalikan');
INSERT INTO peminjaman (id_pinjam, id_anggota, id_petugas, tgl_pinjam, tgl_jatuh_tempo, tgl_kembali, status) VALUES ('PJ015', 'AG018', 'PT001', '2026-11-05', '2026-11-12', '2026-11-11', 'Dikembalikan');
INSERT INTO peminjaman (id_pinjam, id_anggota, id_petugas, tgl_pinjam, tgl_jatuh_tempo, tgl_kembali, status) VALUES ('PJ016', 'AG001', 'PT002', '2026-10-16', '2026-10-23', '2026-10-24', 'Dikembalikan');
INSERT INTO peminjaman (id_pinjam, id_anggota, id_petugas, tgl_pinjam, tgl_jatuh_tempo, tgl_kembali, status) VALUES ('PJ017', 'AG003', 'PT001', '2026-10-21', '2026-10-28', '2026-10-27', 'Dikembalikan');
INSERT INTO peminjaman (id_pinjam, id_anggota, id_petugas, tgl_pinjam, tgl_jatuh_tempo, tgl_kembali, status) VALUES ('PJ018', 'AG009', 'PT002', '2026-10-26', '2026-11-02', '2026-11-04', 'Dikembalikan');
INSERT INTO peminjaman (id_pinjam, id_anggota, id_petugas, tgl_pinjam, tgl_jatuh_tempo, tgl_kembali, status) VALUES ('PJ019', 'AG012', 'PT001', '2026-11-10', '2026-11-17', '2026-11-16', 'Dikembalikan');
INSERT INTO peminjaman (id_pinjam, id_anggota, id_petugas, tgl_pinjam, tgl_jatuh_tempo, tgl_kembali, status) VALUES ('PJ020', 'AG015', 'PT002', '2026-10-06', '2026-10-13', '2026-10-13', 'Dikembalikan');

-- detail_peminjaman (20 baris)
INSERT INTO detail_peminjaman (id_detail, id_pinjam, id_buku, kondisi_kembali) VALUES ('DT001', 'PJ001', 'BK003', NULL);
INSERT INTO detail_peminjaman (id_detail, id_pinjam, id_buku, kondisi_kembali) VALUES ('DT002', 'PJ002', 'BK001', NULL);
INSERT INTO detail_peminjaman (id_detail, id_pinjam, id_buku, kondisi_kembali) VALUES ('DT003', 'PJ003', 'BK005', NULL);
INSERT INTO detail_peminjaman (id_detail, id_pinjam, id_buku, kondisi_kembali) VALUES ('DT004', 'PJ004', 'BK011', NULL);
INSERT INTO detail_peminjaman (id_detail, id_pinjam, id_buku, kondisi_kembali) VALUES ('DT005', 'PJ005', 'BK021', NULL);
INSERT INTO detail_peminjaman (id_detail, id_pinjam, id_buku, kondisi_kembali) VALUES ('DT006', 'PJ006', 'BK010', NULL);
INSERT INTO detail_peminjaman (id_detail, id_pinjam, id_buku, kondisi_kembali) VALUES ('DT007', 'PJ007', 'BK014', NULL);
INSERT INTO detail_peminjaman (id_detail, id_pinjam, id_buku, kondisi_kembali) VALUES ('DT008', 'PJ008', 'BK016', NULL);
INSERT INTO detail_peminjaman (id_detail, id_pinjam, id_buku, kondisi_kembali) VALUES ('DT009', 'PJ009', 'BK022', NULL);
INSERT INTO detail_peminjaman (id_detail, id_pinjam, id_buku, kondisi_kembali) VALUES ('DT010', 'PJ010', 'BK006', NULL);
INSERT INTO detail_peminjaman (id_detail, id_pinjam, id_buku, kondisi_kembali) VALUES ('DT011', 'PJ011', 'BK007', NULL);
INSERT INTO detail_peminjaman (id_detail, id_pinjam, id_buku, kondisi_kembali) VALUES ('DT012', 'PJ012', 'BK002', 'Baik');
INSERT INTO detail_peminjaman (id_detail, id_pinjam, id_buku, kondisi_kembali) VALUES ('DT013', 'PJ013', 'BK012', 'Baik');
INSERT INTO detail_peminjaman (id_detail, id_pinjam, id_buku, kondisi_kembali) VALUES ('DT014', 'PJ014', 'BK019', 'Baik');
INSERT INTO detail_peminjaman (id_detail, id_pinjam, id_buku, kondisi_kembali) VALUES ('DT015', 'PJ015', 'BK008', 'Baik');
INSERT INTO detail_peminjaman (id_detail, id_pinjam, id_buku, kondisi_kembali) VALUES ('DT016', 'PJ016', 'BK015', 'Baik');
INSERT INTO detail_peminjaman (id_detail, id_pinjam, id_buku, kondisi_kembali) VALUES ('DT017', 'PJ017', 'BK021', 'Baik');
INSERT INTO detail_peminjaman (id_detail, id_pinjam, id_buku, kondisi_kembali) VALUES ('DT018', 'PJ018', 'BK004', 'Baik');
INSERT INTO detail_peminjaman (id_detail, id_pinjam, id_buku, kondisi_kembali) VALUES ('DT019', 'PJ019', 'BK013', 'Baik');
INSERT INTO detail_peminjaman (id_detail, id_pinjam, id_buku, kondisi_kembali) VALUES ('DT020', 'PJ020', 'BK022', 'Baik');

-- denda (3 baris)
INSERT INTO denda (id_denda, id_pinjam, hari_terlambat, nominal, status_bayar) VALUES ('DN014', 'PJ014', 2, 2000, 'Lunas');
INSERT INTO denda (id_denda, id_pinjam, hari_terlambat, nominal, status_bayar) VALUES ('DN016', 'PJ016', 1, 1000, 'Lunas');
INSERT INTO denda (id_denda, id_pinjam, hari_terlambat, nominal, status_bayar) VALUES ('DN018', 'PJ018', 2, 2000, 'Lunas');

-- tren_bulanan (12 baris)
INSERT INTO tren_bulanan (urutan, bulan, peminjaman, pengembalian) VALUES (0, 'Jan 26', 38, 35);
INSERT INTO tren_bulanan (urutan, bulan, peminjaman, pengembalian) VALUES (1, 'Feb 26', 45, 42);
INSERT INTO tren_bulanan (urutan, bulan, peminjaman, pengembalian) VALUES (2, 'Mar 26', 41, 38);
INSERT INTO tren_bulanan (urutan, bulan, peminjaman, pengembalian) VALUES (3, 'Apr 26', 52, 49);
INSERT INTO tren_bulanan (urutan, bulan, peminjaman, pengembalian) VALUES (4, 'Mei 26', 47, 44);
INSERT INTO tren_bulanan (urutan, bulan, peminjaman, pengembalian) VALUES (5, 'Jun 26', 58, 55);
INSERT INTO tren_bulanan (urutan, bulan, peminjaman, pengembalian) VALUES (6, 'Jul 26', 63, 60);
INSERT INTO tren_bulanan (urutan, bulan, peminjaman, pengembalian) VALUES (7, 'Agu 26', 55, 52);
INSERT INTO tren_bulanan (urutan, bulan, peminjaman, pengembalian) VALUES (8, 'Sep 26', 61, 58);
INSERT INTO tren_bulanan (urutan, bulan, peminjaman, pengembalian) VALUES (9, 'Okt 26', 72, 69);
INSERT INTO tren_bulanan (urutan, bulan, peminjaman, pengembalian) VALUES (10, 'Nov 26', 68, 65);
INSERT INTO tren_bulanan (urutan, bulan, peminjaman, pengembalian) VALUES (11, 'Des 26', 74, 62);

-- urutan_id (7 baris)
INSERT INTO urutan_id (prefiks, nilai) VALUES ('BK', 24);
INSERT INTO urutan_id (prefiks, nilai) VALUES ('AG', 18);
INSERT INTO urutan_id (prefiks, nilai) VALUES ('KT', 8);
INSERT INTO urutan_id (prefiks, nilai) VALUES ('PJ', 20);
INSERT INTO urutan_id (prefiks, nilai) VALUES ('DT', 20);
INSERT INTO urutan_id (prefiks, nilai) VALUES ('DN', 18);
INSERT INTO urutan_id (prefiks, nilai) VALUES ('PT', 2);

COMMIT;
