-- Skema basis data E-Library Universitas Pamulang (SQLite).
-- Nama tabel dan kolom mengikuti ER-D di docs/perancangan.md.
-- Seluruh pernyataan idempoten sehingga aman dijalankan setiap server menyala.

PRAGMA foreign_keys = ON;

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
