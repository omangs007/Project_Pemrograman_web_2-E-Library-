'use strict';
/* Menghapus berkas basis data lalu membuatnya ulang dari seed.
   Jalankan saat server mati: npm run db:reset */
const fs = require('node:fs');
const path = require('node:path');
const { bukaDatabase, tutupDatabase } = require('./lib/db');

const DB_PATH = process.env.DB_PATH || path.join(__dirname, 'data', 'elibrary.db');
['', '-wal', '-shm'].forEach((akhiran) => fs.rmSync(DB_PATH + akhiran, { force: true }));
const db = bukaDatabase(DB_PATH);
const n = (t) => db.prepare('SELECT COUNT(*) AS n FROM ' + t).get().n;
console.log('Basis data dibuat ulang: ' + DB_PATH);
console.log('petugas ' + n('petugas') + ', buku ' + n('buku') + ', anggota ' + n('anggota') +
  ', peminjaman ' + n('peminjaman') + ', denda ' + n('denda'));
tutupDatabase(db);
