'use strict';
/* Tes integrasi REST API: server sungguhan pada port acak dengan
   basis data SQLite di memori, sehingga tidak menyentuh data pengembangan. */
const { test, before, after, describe } = require('node:test');
const assert = require('node:assert/strict');
const { buatAplikasi } = require('../app');
const { aturan } = require('../lib/frontend');

let app, basis, tokenAdmin, tokenPustakawan;

async function panggil(metode, jalur, { badan, token, mentah, header } = {}) {
  const h = Object.assign({}, header);
  if (token) h.Authorization = 'Bearer ' + token;
  if (badan !== undefined || mentah !== undefined) h['Content-Type'] = h['Content-Type'] || 'application/json';
  const res = await fetch(basis + jalur, {
    method: metode,
    headers: h,
    body: mentah !== undefined ? mentah : (badan !== undefined ? JSON.stringify(badan) : undefined)
  });
  const teks = await res.text();
  let data = null;
  try { data = JSON.parse(teks); } catch (e) { data = teks; }
  return { status: res.status, data };
}

async function masuk(email) {
  const r = await panggil('POST', '/api/auth/login', { badan: { email, sandi: 'admin123' } });
  assert.equal(r.status, 200);
  return r.data.token;
}

const BUKU_BARU = {
  judul: 'Pemrograman Node.js', pengarang: 'Penulis Uji', penerbit: 'Penerbit Uji',
  isbn: '978-602-0000-001', tahunTerbit: 2024, idKategori: 'KT007', lokasiRak: 'r-07-c',
  jumlahTotal: 2, jumlahTersedia: 2, sinopsis: 'Buku uji', cover: ''
};

const ANGGOTA_BARU = {
  nama: 'Anggota Uji', nim: '241011400999', email: 'uji@student.unpam.ac.id',
  telepon: '081234567890', jurusan: 'Teknik Informatika', angkatan: 2024, status: 'Aktif'
};

before(async () => {
  app = buatAplikasi({ dbPath: ':memory:' });
  await new Promise((r) => app.server.listen(0, '127.0.0.1', r));
  basis = 'http://127.0.0.1:' + app.server.address().port;
  tokenAdmin = await masuk('admin@unpam.ac.id');
  tokenPustakawan = await masuk('siti@unpam.ac.id');
});

after(() => app.tutup());

describe('Infrastruktur', () => {
  test('health dapat diakses tanpa login', async () => {
    const r = await panggil('GET', '/api/health');
    assert.equal(r.status, 200);
    assert.equal(r.data.status, 'ok');
  });

  test('endpoint tidak dikenal mengembalikan 404 JSON', async () => {
    const r = await panggil('GET', '/api/tidak-ada', { token: tokenAdmin });
    assert.equal(r.status, 404);
    assert.ok(r.data.galat);
  });

  test('metode salah mengembalikan 405', async () => {
    const r = await panggil('PATCH', '/api/buku', { token: tokenAdmin, badan: {} });
    assert.equal(r.status, 405);
  });

  test('JSON rusak mengembalikan 400', async () => {
    const r = await panggil('POST', '/api/buku', { token: tokenAdmin, mentah: '{rusak' });
    assert.equal(r.status, 400);
  });

  test('Content-Type selain JSON ditolak 415', async () => {
    const r = await panggil('POST', '/api/buku', { token: tokenAdmin, mentah: 'a=1', header: { 'Content-Type': 'text/plain' } });
    assert.equal(r.status, 415);
  });

  test('berkas statis frontend tersaji, kode server tidak', async () => {
    assert.equal((await fetch(basis + '/index.html')).status, 200);
    assert.equal((await fetch(basis + '/assets/js/store.js')).status, 200);
    assert.equal((await fetch(basis + '/server/app.js')).status, 404);
    assert.equal((await fetch(basis + '/server/data/elibrary.db')).status, 404);
    assert.equal((await fetch(basis + '/.git/config')).status, 404);
  });

  test('alamat dengan encoding rusak mengembalikan 400, bukan 500', async () => {
    assert.equal((await fetch(basis + '/%E0%A4%A')).status, 400);
  });
});

describe('Autentikasi', () => {
  test('kata sandi salah ditolak 401', async () => {
    const r = await panggil('POST', '/api/auth/login', { badan: { email: 'admin@unpam.ac.id', sandi: 'salah123' } });
    assert.equal(r.status, 401);
    assert.equal(r.data.field, 'sandi');
  });

  test('surel tidak terdaftar ditolak 401', async () => {
    const r = await panggil('POST', '/api/auth/login', { badan: { email: 'x@unpam.ac.id', sandi: 'admin123' } });
    assert.equal(r.status, 401);
  });

  test('surel tidak peka huruf besar', async () => {
    const r = await panggil('POST', '/api/auth/login', { badan: { email: 'ADMIN@unpam.ac.id', sandi: 'admin123' } });
    assert.equal(r.status, 200);
  });

  test('kata sandi tidak pernah dikirim balik', async () => {
    const r = await panggil('GET', '/api/db', { token: tokenAdmin });
    r.data.petugas.forEach((p) => assert.equal(p.kataSandi, undefined));
    assert.ok(!JSON.stringify(r.data.petugas).includes('kata_sandi'));
  });

  test('endpoint terlindungi menolak tanpa token', async () => {
    assert.equal((await panggil('GET', '/api/db')).status, 401);
    assert.equal((await panggil('GET', '/api/buku', { token: 'a'.repeat(64) })).status, 401);
  });

  test('me mengembalikan petugas pemilik token', async () => {
    const r = await panggil('GET', '/api/auth/me', { token: tokenPustakawan });
    assert.equal(r.status, 200);
    assert.equal(r.data.role, 'Pustakawan');
  });

  test('logout mematikan token', async () => {
    const t = await masuk('admin@unpam.ac.id');
    assert.equal((await panggil('POST', '/api/auth/logout', { token: t })).status, 200);
    assert.equal((await panggil('GET', '/api/auth/me', { token: t })).status, 401);
  });
});

describe('Snapshot dan seed', () => {
  test('isi seed sama dengan data frontend', async () => {
    const r = await panggil('GET', '/api/db', { token: tokenAdmin });
    assert.equal(r.status, 200);
    assert.equal(r.data.petugas.length, 2);
    assert.equal(r.data.kategori.length, 8);
    assert.equal(r.data.buku.length, 24);
    assert.equal(r.data.anggota.length, 18);
    assert.equal(r.data.peminjaman.length, 20);
    assert.equal(r.data.detailPeminjaman.length, 20);
    assert.equal(r.data.trenBulanan.length, 12);
  });

  test('stok tersedia konsisten dengan pinjaman aktif', async () => {
    const { data } = await panggil('GET', '/api/db', { token: tokenAdmin });
    data.buku.forEach((b) => {
      const aktif = data.detailPeminjaman.filter((d) => d.idBuku === b.id &&
        data.peminjaman.some((p) => p.id === d.idPinjam && !p.tglKembali)).length;
      assert.equal(b.jumlahTersedia, b.jumlahTotal - aktif, b.id);
    });
  });
});

describe('Buku', () => {
  let idBaru;

  test('tambah buku menormalkan ISBN dan rak', async () => {
    const r = await panggil('POST', '/api/buku', { token: tokenAdmin, badan: BUKU_BARU });
    assert.equal(r.status, 201);
    assert.equal(r.data.id, 'BK025');
    assert.equal(r.data.isbn, '9786020000001');
    assert.equal(r.data.lokasiRak, 'R-07-C');
    idBaru = r.data.id;
  });

  test('ISBN ganda ditolak 409', async () => {
    const r = await panggil('POST', '/api/buku', { token: tokenAdmin, badan: BUKU_BARU });
    assert.equal(r.status, 409);
    assert.equal(r.data.field, 'isbn');
  });

  test('validasi kolom wajib dan format', async () => {
    const kasus = [
      [{ judul: '' }, 'judul'], [{ judul: 'ab' }, 'judul'], [{ isbn: '123' }, 'isbn'],
      [{ tahunTerbit: 1800 }, 'tahunTerbit'], [{ tahunTerbit: '20x4' }, 'tahunTerbit'],
      [{ idKategori: 'KT999' }, 'idKategori'], [{ lokasiRak: 'Rak 7' }, 'lokasiRak'],
      [{ jumlahTotal: 0 }, 'jumlahTotal'], [{ jumlahTersedia: 5 }, 'jumlahTersedia'],
      [{ cover: 'javascript:alert(1)' }, 'cover']
    ];
    for (const [ubah, field] of kasus) {
      const r = await panggil('POST', '/api/buku', { token: tokenAdmin, badan: Object.assign({}, BUKU_BARU, { isbn: '9786029999999' }, ubah) });
      assert.equal(r.status, 422, JSON.stringify(ubah));
      assert.equal(r.data.field, field, JSON.stringify(ubah));
    }
  });

  test('badan bukan objek ditolak 400', async () => {
    const r = await panggil('POST', '/api/buku', { token: tokenAdmin, badan: [1, 2] });
    assert.equal(r.status, 400);
  });

  test('ambil dan ubah buku', async () => {
    const r = await panggil('PUT', '/api/buku/' + idBaru, { token: tokenAdmin, badan: Object.assign({}, BUKU_BARU, { judul: 'Judul Diubah' }) });
    assert.equal(r.status, 200);
    assert.equal(r.data.judul, 'Judul Diubah');
    const g = await panggil('GET', '/api/buku/' + idBaru, { token: tokenAdmin });
    assert.equal(g.data.judul, 'Judul Diubah');
  });

  test('ubah tidak boleh menurunkan total di bawah eksemplar yang dipinjam', async () => {
    // BK003 punya 1 pinjaman aktif di seed.
    const b = (await panggil('GET', '/api/buku/BK003', { token: tokenAdmin })).data;
    const r = await panggil('PUT', '/api/buku/BK003', { token: tokenAdmin, badan: Object.assign({}, b, { jumlahTotal: 1, jumlahTersedia: 1 }) });
    assert.equal(r.status, 422);
    assert.equal(r.data.field, 'jumlahTersedia');
  });

  test('cari buku dengan kueri', async () => {
    const r = await panggil('GET', '/api/buku?q=laskar', { token: tokenAdmin });
    assert.equal(r.data.length, 1);
    assert.equal(r.data[0].id, 'BK022');
  });

  test('buku yang sedang dipinjam tidak dapat dihapus', async () => {
    const r = await panggil('DELETE', '/api/buku/BK003', { token: tokenAdmin });
    assert.equal(r.status, 409);
  });

  test('buku dengan riwayat transaksi tidak dapat dihapus', async () => {
    const r = await panggil('DELETE', '/api/buku/BK002', { token: tokenAdmin });
    assert.equal(r.status, 409);
    assert.match(r.data.galat, /riwayat/);
  });

  test('hapus buku lalu ID tidak dipakai ulang', async () => {
    assert.equal((await panggil('DELETE', '/api/buku/' + idBaru, { token: tokenAdmin })).status, 200);
    assert.equal((await panggil('GET', '/api/buku/' + idBaru, { token: tokenAdmin })).status, 404);
    const r = await panggil('POST', '/api/buku', { token: tokenAdmin, badan: Object.assign({}, BUKU_BARU, { isbn: '9786021111111' }) });
    assert.equal(r.data.id, 'BK026');
    await panggil('DELETE', '/api/buku/' + r.data.id, { token: tokenAdmin });
  });

  test('sampul gambar base64 yang sah diterima', async () => {
    const cover = 'data:image/png;base64,iVBORw0KGgo=';
    const r = await panggil('POST', '/api/buku', { token: tokenAdmin, badan: Object.assign({}, BUKU_BARU, { isbn: '9786022222222', cover }) });
    assert.equal(r.status, 201);
    assert.equal(r.data.cover, cover);
    await panggil('DELETE', '/api/buku/' + r.data.id, { token: tokenAdmin });
  });
});

describe('Anggota', () => {
  let idBaru;

  test('tambah anggota mengisi tanggal daftar hari ini', async () => {
    const r = await panggil('POST', '/api/anggota', { token: tokenAdmin, badan: ANGGOTA_BARU });
    assert.equal(r.status, 201);
    assert.equal(r.data.id, 'AG019');
    assert.equal(r.data.tglDaftar, aturan.hariIni());
    idBaru = r.data.id;
  });

  test('NIM ganda ditolak 409', async () => {
    const r = await panggil('POST', '/api/anggota', { token: tokenAdmin, badan: Object.assign({}, ANGGOTA_BARU, { nim: '211011400101' }) });
    assert.equal(r.status, 409);
    assert.equal(r.data.field, 'nim');
  });

  test('validasi format anggota', async () => {
    const kasus = [
      [{ nama: 'Al' }, 'nama'], [{ nim: '12ab' }, 'nim'], [{ email: 'bukan-surel' }, 'email'],
      [{ telepon: '0212345' }, 'telepon'], [{ jurusan: 'Kedokteran' }, 'jurusan'],
      [{ angkatan: 2010 }, 'angkatan'], [{ status: 'Cuti' }, 'status']
    ];
    for (const [ubah, field] of kasus) {
      const r = await panggil('POST', '/api/anggota', { token: tokenAdmin, badan: Object.assign({}, ANGGOTA_BARU, { nim: '241011400888' }, ubah) });
      assert.equal(r.status, 422, JSON.stringify(ubah));
      assert.equal(r.data.field, field, JSON.stringify(ubah));
    }
  });

  test('ubah anggota tidak mengubah tanggal daftar', async () => {
    const r = await panggil('PUT', '/api/anggota/' + idBaru, { token: tokenAdmin, badan: Object.assign({}, ANGGOTA_BARU, { status: 'Nonaktif', tglDaftar: '2000-01-01' }) });
    assert.equal(r.status, 200);
    assert.equal(r.data.status, 'Nonaktif');
    assert.equal(r.data.tglDaftar, aturan.hariIni());
  });

  test('anggota dengan pinjaman aktif tidak dapat dihapus', async () => {
    const r = await panggil('DELETE', '/api/anggota/AG001', { token: tokenAdmin });
    assert.equal(r.status, 409);
  });

  test('hapus anggota tanpa riwayat berhasil', async () => {
    assert.equal((await panggil('DELETE', '/api/anggota/' + idBaru, { token: tokenAdmin })).status, 200);
    assert.equal((await panggil('DELETE', '/api/anggota/' + idBaru, { token: tokenAdmin })).status, 404);
  });
});

describe('Sirkulasi', () => {
  test('anggota nonaktif tidak boleh meminjam', async () => {
    const r = await panggil('POST', '/api/peminjaman', { token: tokenAdmin, badan: { idAnggota: 'AG005', idBuku: 'BK001' } });
    assert.equal(r.status, 422);
    assert.equal(r.data.field, 'anggota');
  });

  test('anggota diblokir tidak boleh meminjam', async () => {
    const r = await panggil('POST', '/api/peminjaman', { token: tokenAdmin, badan: { idAnggota: 'AG008', idBuku: 'BK001' } });
    assert.equal(r.status, 422);
  });

  test('tanggal pinjam di masa depan ditolak', async () => {
    const r = await panggil('POST', '/api/peminjaman', {
      token: tokenAdmin, badan: { idAnggota: 'AG002', idBuku: 'BK001', tglPinjam: aturan.tambahHari(aturan.hariIni(), 3) }
    });
    assert.equal(r.status, 422);
    assert.equal(r.data.field, 'tglPinjam');
  });

  test('tanggal yang tidak ada di kalender ditolak', async () => {
    const r = await panggil('POST', '/api/peminjaman', { token: tokenAdmin, badan: { idAnggota: 'AG002', idBuku: 'BK001', tglPinjam: '2026-02-30' } });
    assert.equal(r.status, 422);
  });

  test('catat peminjaman mengurangi stok dan mencatat petugas dari token', async () => {
    const sebelum = (await panggil('GET', '/api/buku/BK024', { token: tokenAdmin })).data.jumlahTersedia;
    const r = await panggil('POST', '/api/peminjaman', { token: tokenPustakawan, badan: { idAnggota: 'AG004', idBuku: 'BK024', idPetugas: 'PT001' } });
    assert.equal(r.status, 201);
    assert.equal(r.data.idPetugas, 'PT002');
    assert.equal(r.data.tglJatuhTempo, aturan.jatuhTempo(aturan.hariIni()));
    const sesudah = (await panggil('GET', '/api/buku/BK024', { token: tokenAdmin })).data.jumlahTersedia;
    assert.equal(sesudah, sebelum - 1);
  });

  test('stok habis ditolak', async () => {
    // BK024 total 2: satu sudah dipinjam di tes sebelumnya.
    assert.equal((await panggil('POST', '/api/peminjaman', { token: tokenAdmin, badan: { idAnggota: 'AG006', idBuku: 'BK024' } })).status, 201);
    const r = await panggil('POST', '/api/peminjaman', { token: tokenAdmin, badan: { idAnggota: 'AG009', idBuku: 'BK024' } });
    assert.equal(r.status, 422);
    assert.equal(r.data.field, 'buku');
  });

  test('batas maksimal tiga buku per anggota', async () => {
    // AG010 punya 1 pinjaman aktif di seed.
    assert.equal((await panggil('POST', '/api/peminjaman', { token: tokenAdmin, badan: { idAnggota: 'AG010', idBuku: 'BK020' } })).status, 201);
    assert.equal((await panggil('POST', '/api/peminjaman', { token: tokenAdmin, badan: { idAnggota: 'AG010', idBuku: 'BK018' } })).status, 201);
    const r = await panggil('POST', '/api/peminjaman', { token: tokenAdmin, badan: { idAnggota: 'AG010', idBuku: 'BK017' } });
    assert.equal(r.status, 422);
    assert.match(r.data.galat, /batas maksimal/);
  });

  test('pengembalian terlambat membuat denda belum lunas', async () => {
    // PJ006: dipinjam 15 hari lalu, jatuh tempo 8 hari lalu.
    const sebelum = (await panggil('GET', '/api/buku/BK010', { token: tokenAdmin })).data.jumlahTersedia;
    const r = await panggil('POST', '/api/peminjaman/PJ006/kembali', { token: tokenAdmin, badan: {} });
    assert.equal(r.status, 200);
    assert.equal(r.data.pinjam.status, 'Dikembalikan');
    assert.equal(r.data.denda.hariTerlambat, 8);
    assert.equal(r.data.denda.nominal, 8000);
    assert.equal(r.data.denda.statusBayar, 'Belum Lunas');
    const sesudah = (await panggil('GET', '/api/buku/BK010', { token: tokenAdmin })).data.jumlahTersedia;
    assert.equal(sesudah, sebelum + 1);
  });

  test('pengembalian kedua tidak mengubah apa pun', async () => {
    const r = await panggil('POST', '/api/peminjaman/PJ006/kembali', { token: tokenAdmin });
    assert.equal(r.status, 200);
    assert.equal(r.data.sudahDikembalikan, true);
    const { data } = await panggil('GET', '/api/denda', { token: tokenAdmin });
    assert.equal(data.filter((d) => d.idPinjam === 'PJ006').length, 1);
  });

  test('pengembalian tepat waktu tanpa denda', async () => {
    // PJ001: dipinjam 3 hari lalu.
    const r = await panggil('POST', '/api/peminjaman/PJ001/kembali', { token: tokenAdmin, badan: {} });
    assert.equal(r.status, 200);
    assert.equal(r.data.denda, null);
  });

  test('tanggal kembali sebelum tanggal pinjam ditolak', async () => {
    const r = await panggil('POST', '/api/peminjaman/PJ002/kembali', { token: tokenAdmin, badan: { tglKembali: '2000-01-01' } });
    assert.equal(r.status, 422);
  });

  test('transaksi tidak dikenal mengembalikan 404', async () => {
    assert.equal((await panggil('POST', '/api/peminjaman/PJ999/kembali', { token: tokenAdmin })).status, 404);
  });

  test('bayar denda mengubah status menjadi lunas', async () => {
    const denda = (await panggil('GET', '/api/denda', { token: tokenAdmin })).data.find((d) => d.idPinjam === 'PJ006');
    const r = await panggil('POST', '/api/denda/' + denda.id + '/bayar', { token: tokenAdmin });
    assert.equal(r.status, 200);
    assert.equal(r.data.statusBayar, 'Lunas');
  });

  test('saringan status peminjaman', async () => {
    const aktif = (await panggil('GET', '/api/peminjaman?status=aktif', { token: tokenAdmin })).data;
    assert.ok(aktif.length > 0 && aktif.every((p) => !p.tglKembali));
  });
});

describe('Laporan dan statistik', () => {
  test('laporan periode menyaring berdasarkan tanggal pinjam', async () => {
    const dari = aturan.tambahHari(aturan.hariIni(), -10);
    const r = await panggil('GET', '/api/laporan?dari=' + dari, { token: tokenAdmin });
    assert.equal(r.status, 200);
    assert.ok(r.data.transaksi.every((t) => t.tglPinjam >= dari));
    assert.equal(r.data.ringkasan.totalPeminjaman, r.data.transaksi.length);
  });

  test('laporan dengan rentang terbalik ditolak', async () => {
    const r = await panggil('GET', '/api/laporan?dari=2026-12-01&sampai=2026-01-01', { token: tokenAdmin });
    assert.equal(r.status, 422);
  });

  test('statistik menghitung pinjaman aktif', async () => {
    const s = (await panggil('GET', '/api/statistik', { token: tokenAdmin })).data;
    const aktif = (await panggil('GET', '/api/peminjaman?status=aktif', { token: tokenAdmin })).data.length;
    assert.equal(s.pinjamanAktif, aktif);
    assert.equal(s.judulBuku, 24);
  });
});

describe('Reset data demo', () => {
  test('pustakawan tidak boleh mereset', async () => {
    assert.equal((await panggil('POST', '/api/reset', { token: tokenPustakawan })).status, 403);
  });

  test('administrator mereset ke seed tanpa memutus sesi', async () => {
    const r = await panggil('POST', '/api/reset', { token: tokenAdmin });
    assert.equal(r.status, 200);
    assert.equal(r.data.buku.length, 24);
    assert.equal(r.data.peminjaman.length, 20);
    assert.equal(r.data.denda.filter((d) => d.statusBayar === 'Belum Lunas').length, 0);
    assert.equal((await panggil('GET', '/api/auth/me', { token: tokenPustakawan })).status, 200);
    const baru = await panggil('POST', '/api/buku', { token: tokenAdmin, badan: Object.assign({}, BUKU_BARU, { isbn: '9786023333333' }) });
    assert.equal(baru.data.id, 'BK025');
  });
});
