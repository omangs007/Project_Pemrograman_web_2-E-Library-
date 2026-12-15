'use strict';
/* Mengekspor isi basis data ke berkas SQL (skema + INSERT) di server/db/elibrary.sql.
   Dump ini dapat diimpor ke alat SQLite lain, misalnya DB Browser for SQLite
   atau perintah: sqlite3 elibrary.db < elibrary.sql
   Jalankan: npm run db:export */
const fs = require('node:fs');
const path = require('node:path');
const { bukaDatabase, tutupDatabase } = require('./lib/db');

const DB_PATH = process.env.DB_PATH || path.join(__dirname, 'data', 'elibrary.db');
const TUJUAN = process.env.SQL_PATH || path.join(__dirname, 'db', 'elibrary.sql');
// Urutan mengikuti foreign key agar dump dapat diimpor tanpa galat.
const TABEL = ['petugas', 'kategori', 'buku', 'anggota', 'peminjaman', 'detail_peminjaman', 'denda', 'tren_bulanan', 'urutan_id'];

function nilaiSql(v) {
  if (v === null || v === undefined) return 'NULL';
  if (typeof v === 'number' || typeof v === 'bigint') return String(v);
  return "'" + String(v).replace(/'/g, "''") + "'";
}

const db = bukaDatabase(DB_PATH);
const baris = [
  '-- Dump basis data E-Library Universitas Pamulang',
  '-- Dibuat ' + new Date().toISOString() + ' oleh server/export-db.js',
  '-- Kata sandi petugas tersimpan sebagai hash scrypt; sandi demo: admin123',
  '',
  'BEGIN TRANSACTION;',
  fs.readFileSync(path.join(__dirname, 'db', 'schema.sql'), 'utf8').replace(/^PRAGMA foreign_keys = ON;\s*$/m, '').trim(),
  ''
];
TABEL.forEach((t) => {
  const isi = db.prepare('SELECT * FROM ' + t).all();
  if (!isi.length) return;
  const kolom = Object.keys(isi[0]);
  baris.push('-- ' + t + ' (' + isi.length + ' baris)');
  isi.forEach((r) => {
    baris.push('INSERT INTO ' + t + ' (' + kolom.join(', ') + ') VALUES (' + kolom.map((k) => nilaiSql(r[k])).join(', ') + ');');
  });
  baris.push('');
});
baris.push('COMMIT;', '');
fs.writeFileSync(TUJUAN, baris.join('\n'));
tutupDatabase(db);
console.log('Dump SQL ditulis ke ' + TUJUAN);
