'use strict';
/* Server HTTP: REST API di bawah /api dan berkas statis frontend dari akar proyek.
   Tanpa framework maupun paket npm — cukup modul bawaan Node.js 22.5 ke atas. */
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { bukaDatabase, tutupDatabase, peta } = require('./lib/db');
const auth = require('./lib/auth');
const L = require('./lib/layanan');

const AKAR_STATIS = path.join(__dirname, '..');
const BATAS_BADAN = 3 * 1024 * 1024;   // sampul base64 1 MB + ruang untuk kolom lain

const MIME = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.webp': 'image/webp', '.ico': 'image/x-icon', '.md': 'text/plain; charset=utf-8', '.txt': 'text/plain; charset=utf-8'
};

// Berkas dan folder yang tidak boleh disajikan sebagai statis.
const TERLARANG = /^\/(server|\.git|\.superpowers|\.playwright-mcp|node_modules)(\/|$)|\/\.[^/]*$/i;

/* --- Pembantu respons -------------------------------------------- */
function kirimJson(res, status, data) {
  const isi = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(isi),
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff'
  });
  res.end(isi);
}

function bacaBadan(req) {
  return new Promise((resolve, reject) => {
    let ukuran = 0;
    const potongan = [];
    req.on('data', (c) => {
      ukuran += c.length;
      if (ukuran > BATAS_BADAN) {
        reject(new L.GalatApi(413, 'Ukuran data melebihi batas 3 MB.'));
        req.destroy();
        return;
      }
      potongan.push(c);
    });
    req.on('end', () => {
      if (!potongan.length) return resolve({});
      const teks = Buffer.concat(potongan).toString('utf8');
      try { resolve(JSON.parse(teks)); }
      catch (e) { reject(new L.GalatApi(400, 'Badan permintaan bukan JSON yang valid.')); }
    });
    req.on('error', reject);
  });
}

function tokenDari(req) {
  const h = req.headers.authorization || '';
  const cocok = /^Bearer\s+([a-f0-9]{64})$/i.exec(h);
  return cocok ? cocok[1] : null;
}

/* --- Tabel rute API ----------------------------------------------- */
// Setiap rute: [metode, pola, penangan, opsi]. Penangan menerima konteks
// { db, req, params, query, badan, petugas, token } dan mengembalikan [status, data].
function buatRute() {
  const R = [];
  const rute = (metode, pola, fn, opsi = {}) => {
    const kunci = [];
    const regex = new RegExp('^' + pola.replace(/:(\w+)/g, (_, k) => { kunci.push(k); return '([^/]+)'; }) + '$');
    R.push({ metode, regex, kunci, fn, publik: !!opsi.publik, peran: opsi.peran || null });
  };

  rute('GET', '/api/health', () => [200, { status: 'ok', layanan: 'E-Library API', waktu: new Date().toISOString() }], { publik: true });

  /* Autentikasi */
  rute('POST', '/api/auth/login', ({ db, badan }) => {
    const email = String((badan && badan.email) || '').trim().toLowerCase();
    const sandi = String((badan && badan.sandi) || '');
    if (!email || !sandi) throw new L.GalatApi(422, 'Surel dan kata sandi wajib diisi.', email ? 'sandi' : 'email');
    const baris = db.prepare('SELECT * FROM petugas WHERE email = ?').get(email);
    if (!baris || !auth.cocokSandi(sandi, baris.kata_sandi)) {
      throw new L.GalatApi(401, 'Surel atau kata sandi tidak cocok.', 'sandi');
    }
    const sesi = auth.buatSesi(db, baris.id_petugas);
    return [200, { token: sesi.token, kedaluwarsa: new Date(sesi.kedaluwarsa).toISOString(), petugas: peta.petugas(baris) }];
  }, { publik: true });

  rute('POST', '/api/auth/logout', ({ db, token }) => { auth.hapusSesi(db, token); return [200, { keluar: true }]; });
  rute('GET', '/api/auth/me', ({ petugas }) => [200, peta.petugas(petugas)]);

  /* Snapshot seluruh data untuk hidrasi cache frontend */
  rute('GET', '/api/db', ({ db }) => [200, L.snapshot(db)]);
  rute('GET', '/api/statistik', ({ db }) => [200, L.statistik(db)]);
  rute('GET', '/api/laporan', ({ db, query }) => [200, L.laporan(db, query)]);

  /* Referensi */
  rute('GET', '/api/kategori', ({ db }) => [200, L.semua(db, 'kategori')]);
  rute('GET', '/api/petugas', ({ db }) => [200, L.semua(db, 'petugas')]);
  rute('GET', '/api/tren', ({ db }) => [200, L.semua(db, 'tren')]);

  /* Buku */
  rute('GET', '/api/buku', ({ db, query }) => {
    let daftar = L.semua(db, 'buku');
    const q = String(query.q || '').trim().toLowerCase();
    if (q) daftar = daftar.filter((b) => [b.judul, b.pengarang, b.isbn, b.penerbit].some((x) => String(x).toLowerCase().includes(q)));
    if (query.kategori) daftar = daftar.filter((b) => b.idKategori === query.kategori);
    return [200, daftar];
  });
  rute('GET', '/api/buku/:id', ({ db, params }) => {
    const b = L.cariBuku(db, params.id);
    if (!b) throw new L.GalatApi(404, 'Buku tidak ditemukan.');
    return [200, b];
  });
  rute('POST', '/api/buku', ({ db, badan }) => [201, L.tambahBuku(db, badan)]);
  rute('PUT', '/api/buku/:id', ({ db, params, badan }) => [200, L.ubahBuku(db, params.id, badan)]);
  rute('DELETE', '/api/buku/:id', ({ db, params }) => [200, L.hapusBuku(db, params.id)]);

  /* Anggota */
  rute('GET', '/api/anggota', ({ db, query }) => {
    let daftar = L.semua(db, 'anggota');
    const q = String(query.q || '').trim().toLowerCase();
    if (q) daftar = daftar.filter((a) => [a.nama, a.nim, a.email].some((x) => String(x).toLowerCase().includes(q)));
    if (query.status) daftar = daftar.filter((a) => a.status === query.status);
    return [200, daftar];
  });
  rute('GET', '/api/anggota/:id', ({ db, params }) => {
    const a = L.cariAnggota(db, params.id);
    if (!a) throw new L.GalatApi(404, 'Anggota tidak ditemukan.');
    return [200, a];
  });
  rute('POST', '/api/anggota', ({ db, badan }) => [201, L.tambahAnggota(db, badan)]);
  rute('PUT', '/api/anggota/:id', ({ db, params, badan }) => [200, L.ubahAnggota(db, params.id, badan)]);
  rute('DELETE', '/api/anggota/:id', ({ db, params }) => [200, L.hapusAnggota(db, params.id)]);

  /* Sirkulasi */
  rute('GET', '/api/peminjaman', ({ db, query }) => {
    let daftar = L.semua(db, 'peminjaman');
    if (query.status === 'aktif') daftar = daftar.filter((p) => !p.tglKembali);
    if (query.status === 'riwayat') daftar = daftar.filter((p) => !!p.tglKembali);
    return [200, daftar];
  });
  rute('GET', '/api/peminjaman/:id', ({ db, params }) => {
    const p = L.cariPinjam(db, params.id);
    if (!p) throw new L.GalatApi(404, 'Transaksi tidak ditemukan.');
    return [200, p];
  });
  rute('POST', '/api/peminjaman', ({ db, badan, petugas }) => [201, L.catatPeminjaman(db, badan, petugas)]);
  rute('POST', '/api/peminjaman/:id/kembali', ({ db, params, badan }) => [200, L.prosesPengembalian(db, params.id, badan)]);

  /* Denda */
  rute('GET', '/api/denda', ({ db }) => [200, L.semua(db, 'denda')]);
  rute('POST', '/api/denda/:id/bayar', ({ db, params }) => [200, L.bayarDenda(db, params.id)]);

  /* Pemeliharaan */
  rute('POST', '/api/reset', ({ db }) => [200, L.resetData(db)], { peran: 'Administrator' });

  return R;
}

/* --- Berkas statis ------------------------------------------------- */
function sajikanStatis(req, res, pathname) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { Allow: 'GET, HEAD' });
    return res.end();
  }
  let p = pathname;
  if (p.endsWith('/')) p += 'index.html';
  if (TERLARANG.test(p)) { res.writeHead(404); return res.end('404'); }
  const berkas = path.join(AKAR_STATIS, p);
  if (!berkas.startsWith(AKAR_STATIS + path.sep)) { res.writeHead(403); return res.end(); }
  fs.readFile(berkas, (e, data) => {
    if (e) { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); return res.end('404'); }
    res.writeHead(200, {
      'Content-Type': MIME[path.extname(berkas).toLowerCase()] || 'application/octet-stream',
      'X-Content-Type-Options': 'nosniff'
    });
    res.end(req.method === 'HEAD' ? undefined : data);
  });
}

/* --- Aplikasi -------------------------------------------------------- */
function buatAplikasi({ dbPath, log = false } = {}) {
  const db = bukaDatabase(dbPath || ':memory:');
  const daftarRute = buatRute();

  async function tanganiApi(req, res, url) {
    const cocokPath = daftarRute.filter((r) => r.regex.test(url.pathname));
    if (!cocokPath.length) return kirimJson(res, 404, { galat: 'Endpoint tidak ditemukan.' });
    const r = cocokPath.find((x) => x.metode === req.method);
    if (!r) {
      res.setHeader('Allow', cocokPath.map((x) => x.metode).join(', '));
      return kirimJson(res, 405, { galat: 'Metode ' + req.method + ' tidak didukung untuk endpoint ini.' });
    }

    const nilai = r.regex.exec(url.pathname).slice(1);
    const params = {};
    r.kunci.forEach((k, i) => { params[k] = decodeURIComponent(nilai[i]); });

    const token = tokenDari(req);
    const petugas = auth.petugasDariToken(db, token);
    if (!r.publik && !petugas) return kirimJson(res, 401, { galat: 'Sesi tidak valid atau sudah berakhir. Silakan masuk kembali.' });
    if (r.peran && petugas.role !== r.peran) {
      return kirimJson(res, 403, { galat: 'Tindakan ini hanya untuk ' + r.peran + '.' });
    }

    const butuhBadan = req.method === 'POST' || req.method === 'PUT' || req.method === 'PATCH';
    if (butuhBadan && req.headers['content-length'] !== '0' && req.headers['content-type'] &&
        !/^application\/json\b/i.test(req.headers['content-type'])) {
      return kirimJson(res, 415, { galat: 'Gunakan Content-Type: application/json.' });
    }
    const badan = butuhBadan ? await bacaBadan(req) : {};
    const query = Object.fromEntries(url.searchParams);
    const [status, data] = r.fn({ db, req, params, query, badan, petugas, token });
    kirimJson(res, status, data);
  }

  const server = http.createServer(async (req, res) => {
    const mulai = Date.now();
    let url;
    try { url = new URL(req.url, 'http://localhost'); }
    catch (e) { res.writeHead(400); return res.end(); }

    if (log && url.pathname.startsWith('/api')) {
      res.on('finish', () => console.log(`${req.method} ${url.pathname} ${res.statusCode} ${Date.now() - mulai}ms`));
    }

    try {
      if (url.pathname === '/api' || url.pathname.startsWith('/api/')) await tanganiApi(req, res, url);
      else sajikanStatis(req, res, decodeURIComponent(url.pathname));
    } catch (e) {
      if (e instanceof L.GalatApi) {
        kirimJson(res, e.status, { galat: e.message, field: e.field });
      } else if (e instanceof URIError) {
        kirimJson(res, 400, { galat: 'Alamat permintaan tidak valid.' });
      } else {
        console.error('[galat]', e);
        if (!res.headersSent) kirimJson(res, 500, { galat: 'Terjadi galat pada server.' });
      }
    }
  });

  return {
    server,
    db,
    tutup() { server.close(); tutupDatabase(db); }
  };
}

module.exports = { buatAplikasi };
