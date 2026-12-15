'use strict';
/* Koneksi SQLite (modul bawaan node:sqlite), skema, seed, dan pemetaan
   baris snake_case basis data ke objek camelCase yang dipakai frontend. */
const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const { Data } = require('./frontend');
const { hashSandi } = require('./auth');

const SKEMA = fs.readFileSync(path.join(__dirname, '..', 'db', 'schema.sql'), 'utf8');
const SANDI_AWAL = 'admin123';

const PREFIKS = {
  buku: 'BK', anggota: 'AG', kategori: 'KT', peminjaman: 'PJ',
  detailPeminjaman: 'DT', denda: 'DN', petugas: 'PT'
};

// Tabel dan kolom kunci untuk tiap prefiks, dipakai saat mencari ID tertinggi.
const TABEL_PREFIKS = {
  BK: ['buku', 'id_buku'], AG: ['anggota', 'id_anggota'], KT: ['kategori', 'id_kategori'],
  PJ: ['peminjaman', 'id_pinjam'], DT: ['detail_peminjaman', 'id_detail'],
  DN: ['denda', 'id_denda'], PT: ['petugas', 'id_petugas']
};

function bukaDatabase(lokasi) {
  if (lokasi !== ':memory:') fs.mkdirSync(path.dirname(lokasi), { recursive: true });
  const db = new DatabaseSync(lokasi);
  db.exec('PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000;');
  db.exec(SKEMA);
  const jumlah = db.prepare('SELECT COUNT(*) AS n FROM petugas').get().n;
  if (jumlah === 0) transaksi(db, () => isiSeed(db));
  return db;
}

/* Menutup koneksi setelah memindahkan isi WAL ke berkas utama, sehingga
   elibrary.db selalu utuh sebagai satu berkas (aman di-commit dan disalin). */
function tutupDatabase(db) {
  try { db.exec('PRAGMA wal_checkpoint(TRUNCATE)'); } catch (e) { /* abaikan */ }
  db.close();
}

/* Menjalankan fn dalam satu transaksi: semua perubahan tersimpan, atau tidak sama sekali. */
function transaksi(db, fn) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const hasil = fn();
    db.exec('COMMIT');
    return hasil;
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
}

/* Mengosongkan data perpustakaan. Petugas dan sesi login tetap utuh. */
function kosongkan(db) {
  ['denda', 'detail_peminjaman', 'peminjaman', 'buku', 'anggota',
    'kategori', 'tren_bulanan', 'urutan_id'].forEach((t) => db.exec('DELETE FROM ' + t));
}

/* Mengisi basis data dari seed frontend (assets/js/data.js).
   Tabel petugas sengaja tidak disentuh saat reset agar sesi lain tidak
   kehilangan pemiliknya; petugas hanya dibuat saat basis data masih kosong. */
function isiSeed(db, { pertahankanPetugas = false } = {}) {
  const s = Data.buatSeed();

  if (!pertahankanPetugas) {
    const ins = db.prepare('INSERT INTO petugas (id_petugas, nama, username, email, role, kata_sandi) VALUES (?, ?, ?, ?, ?, ?)');
    s.petugas.forEach((p) => ins.run(p.id, p.nama, p.username, p.email, p.role, hashSandi(SANDI_AWAL)));
  }

  const insK = db.prepare('INSERT INTO kategori (id_kategori, nama_kategori, kode_ddc) VALUES (?, ?, ?)');
  s.kategori.forEach((k) => insK.run(k.id, k.nama, k.kodeDdc));

  const insB = db.prepare(
    'INSERT INTO buku (id_buku, isbn, judul, pengarang, penerbit, tahun_terbit, id_kategori, ' +
    'jumlah_total, jumlah_tersedia, lokasi_rak, cover, sinopsis) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');
  s.buku.forEach((b) => insB.run(b.id, b.isbn, b.judul, b.pengarang, b.penerbit, b.tahunTerbit,
    b.idKategori, b.jumlahTotal, b.jumlahTersedia, b.lokasiRak, b.cover || '', b.sinopsis || ''));

  const insA = db.prepare(
    'INSERT INTO anggota (id_anggota, nim, nama, email, telepon, jurusan, angkatan, tgl_daftar, status) ' +
    'VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)');
  s.anggota.forEach((a) => insA.run(a.id, a.nim, a.nama, a.email, a.telepon, a.jurusan, a.angkatan, a.tglDaftar, a.status));

  const insP = db.prepare(
    'INSERT INTO peminjaman (id_pinjam, id_anggota, id_petugas, tgl_pinjam, tgl_jatuh_tempo, tgl_kembali, status) ' +
    'VALUES (?, ?, ?, ?, ?, ?, ?)');
  s.peminjaman.forEach((p) => insP.run(p.id, p.idAnggota, p.idPetugas, p.tglPinjam, p.tglJatuhTempo, p.tglKembali, p.status));

  const insD = db.prepare('INSERT INTO detail_peminjaman (id_detail, id_pinjam, id_buku, kondisi_kembali) VALUES (?, ?, ?, ?)');
  s.detailPeminjaman.forEach((d) => insD.run(d.id, d.idPinjam, d.idBuku, d.kondisiKembali));

  const insN = db.prepare('INSERT INTO denda (id_denda, id_pinjam, hari_terlambat, nominal, status_bayar) VALUES (?, ?, ?, ?, ?)');
  s.denda.forEach((d) => insN.run(d.id, d.idPinjam, d.hariTerlambat, d.nominal, d.statusBayar));

  const insT = db.prepare('INSERT INTO tren_bulanan (urutan, bulan, peminjaman, pengembalian) VALUES (?, ?, ?, ?)');
  s.trenBulanan.forEach((t, i) => insT.run(i, t.bulan, t.peminjaman, t.pengembalian));

  Object.keys(TABEL_PREFIKS).forEach((prefiks) => {
    db.prepare('INSERT OR REPLACE INTO urutan_id (prefiks, nilai) VALUES (?, ?)').run(prefiks, idTertinggi(db, prefiks));
  });
}

function idTertinggi(db, prefiks) {
  const [tabel, kolom] = TABEL_PREFIKS[prefiks];
  const baris = db.prepare(
    `SELECT MAX(CAST(SUBSTR(${kolom}, ${prefiks.length + 1}) AS INTEGER)) AS n FROM ${tabel} WHERE ${kolom} LIKE ?`
  ).get(prefiks + '%');
  return baris.n || 0;
}

/* ID berikutnya diambil dari angka tertinggi yang pernah dipakai,
   sehingga menghapus baris terakhir tidak membuat ID-nya terpakai ulang. */
function idBerikutnya(db, prefiks) {
  const tersimpan = db.prepare('SELECT nilai FROM urutan_id WHERE prefiks = ?').get(prefiks);
  const berikutnya = Math.max(tersimpan ? tersimpan.nilai : 0, idTertinggi(db, prefiks)) + 1;
  db.prepare('INSERT OR REPLACE INTO urutan_id (prefiks, nilai) VALUES (?, ?)').run(prefiks, berikutnya);
  return prefiks + String(berikutnya).padStart(3, '0');
}

/* --- Pemetaan baris ke objek API --------------------------------- */
const peta = {
  petugas: (r) => r && { id: r.id_petugas, nama: r.nama, username: r.username, email: r.email, role: r.role },
  kategori: (r) => r && { id: r.id_kategori, nama: r.nama_kategori, kodeDdc: r.kode_ddc },
  buku: (r) => r && {
    id: r.id_buku, isbn: r.isbn, judul: r.judul, pengarang: r.pengarang, penerbit: r.penerbit,
    tahunTerbit: r.tahun_terbit, idKategori: r.id_kategori, jumlahTotal: r.jumlah_total,
    jumlahTersedia: r.jumlah_tersedia, lokasiRak: r.lokasi_rak, cover: r.cover, sinopsis: r.sinopsis
  },
  anggota: (r) => r && {
    id: r.id_anggota, nim: r.nim, nama: r.nama, email: r.email, telepon: r.telepon,
    jurusan: r.jurusan, angkatan: r.angkatan, tglDaftar: r.tgl_daftar, status: r.status
  },
  peminjaman: (r) => r && {
    id: r.id_pinjam, idAnggota: r.id_anggota, idPetugas: r.id_petugas, tglPinjam: r.tgl_pinjam,
    tglJatuhTempo: r.tgl_jatuh_tempo, tglKembali: r.tgl_kembali, status: r.status
  },
  detailPeminjaman: (r) => r && { id: r.id_detail, idPinjam: r.id_pinjam, idBuku: r.id_buku, kondisiKembali: r.kondisi_kembali },
  denda: (r) => r && {
    id: r.id_denda, idPinjam: r.id_pinjam, hariTerlambat: r.hari_terlambat,
    nominal: r.nominal, statusBayar: r.status_bayar
  },
  tren: (r) => r && { bulan: r.bulan, peminjaman: r.peminjaman, pengembalian: r.pengembalian }
};

module.exports = { bukaDatabase, tutupDatabase, transaksi, kosongkan, isiSeed, idBerikutnya, peta, PREFIKS, SANDI_AWAL };
