'use strict';
/* Logika bisnis server. Seluruh masukan divalidasi ulang di sini walaupun
   frontend sudah memvalidasi, karena API dapat dipanggil tanpa melalui halaman. */
const { transaksi, kosongkan, isiSeed, idBerikutnya, peta } = require('./db');
const { aturan } = require('./frontend');

class GalatApi extends Error {
  constructor(status, pesan, field) {
    super(pesan);
    this.status = status;
    this.field = field || null;
  }
}

const STATUS_ANGGOTA = ['Aktif', 'Nonaktif', 'Diblokir'];
const JURUSAN = ['Teknik Informatika', 'Manajemen', 'Akuntansi', 'Ilmu Hukum', 'Sastra Inggris', 'Teknik Industri'];
const TIPE_SAMPUL = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/;
const BATAS_SAMPUL = Math.ceil(1024 * 1024 * 4 / 3) + 64;   // 1 MB biner setelah base64
const POLA_TANGGAL = /^\d{4}-\d{2}-\d{2}$/;

/* --- Pembantu validasi ------------------------------------------- */
function teks(v) { return typeof v === 'string' ? v.trim() : (v === undefined || v === null ? '' : String(v).trim()); }

function wajib(nilai, field, pesan) {
  if (teks(nilai) === '') throw new GalatApi(422, pesan, field);
}

function bilanganBulat(nilai, field, label) {
  const s = teks(nilai);
  if (!/^\d+$/.test(s) || !Number.isSafeInteger(Number(s))) {
    throw new GalatApi(422, label + ' harus berupa bilangan bulat yang valid', field);
  }
  return Number(s);
}

function tanggalValid(iso) {
  if (!POLA_TANGGAL.test(iso)) return false;
  const d = new Date(iso + 'T00:00:00Z');
  return !isNaN(d) && d.toISOString().slice(0, 10) === iso;
}

function objek(badan) {
  if (!badan || typeof badan !== 'object' || Array.isArray(badan)) {
    throw new GalatApi(400, 'Badan permintaan harus berupa objek JSON.');
  }
  return badan;
}

/* --- Pembacaan ----------------------------------------------------- */
function semua(db, nama) {
  const SQL = {
    petugas: 'SELECT * FROM petugas ORDER BY id_petugas',
    kategori: 'SELECT * FROM kategori ORDER BY id_kategori',
    buku: 'SELECT * FROM buku ORDER BY id_buku',
    anggota: 'SELECT * FROM anggota ORDER BY id_anggota',
    peminjaman: 'SELECT * FROM peminjaman ORDER BY id_pinjam',
    detailPeminjaman: 'SELECT * FROM detail_peminjaman ORDER BY id_detail',
    denda: 'SELECT * FROM denda ORDER BY id_denda',
    tren: 'SELECT * FROM tren_bulanan ORDER BY urutan'
  };
  return db.prepare(SQL[nama]).all().map(peta[nama]);
}

/* Seluruh isi basis data dalam bentuk yang sama dengan localStorage frontend. */
function snapshot(db) {
  return {
    petugas: semua(db, 'petugas'),
    kategori: semua(db, 'kategori'),
    buku: semua(db, 'buku'),
    anggota: semua(db, 'anggota'),
    peminjaman: semua(db, 'peminjaman'),
    detailPeminjaman: semua(db, 'detailPeminjaman'),
    denda: semua(db, 'denda'),
    trenBulanan: semua(db, 'tren')
  };
}

function cariBuku(db, id) { return peta.buku(db.prepare('SELECT * FROM buku WHERE id_buku = ?').get(id)); }
function cariAnggota(db, id) { return peta.anggota(db.prepare('SELECT * FROM anggota WHERE id_anggota = ?').get(id)); }
function cariPinjam(db, id) { return peta.peminjaman(db.prepare('SELECT * FROM peminjaman WHERE id_pinjam = ?').get(id)); }
function cariDenda(db, id) { return peta.denda(db.prepare('SELECT * FROM denda WHERE id_denda = ?').get(id)); }

function wajibAda(hasil, pesan) {
  if (!hasil) throw new GalatApi(404, pesan);
  return hasil;
}

function jumlahPinjamanAktif(db, idAnggota) {
  return db.prepare('SELECT COUNT(*) AS n FROM peminjaman WHERE id_anggota = ? AND tgl_kembali IS NULL').get(idAnggota).n;
}

function jumlahBukuDipinjam(db, idBuku) {
  return db.prepare(
    'SELECT COUNT(*) AS n FROM detail_peminjaman d JOIN peminjaman p ON p.id_pinjam = d.id_pinjam ' +
    'WHERE d.id_buku = ? AND p.tgl_kembali IS NULL').get(idBuku).n;
}

/* --- Buku ------------------------------------------------------------ */
function validasiBuku(db, badan, idSaatIni) {
  const b = objek(badan);
  const tahunIni = new Date().getFullYear();

  wajib(b.judul, 'judul', 'Judul buku wajib diisi');
  if (teks(b.judul).length < 3) throw new GalatApi(422, 'Judul minimal 3 karakter', 'judul');
  wajib(b.pengarang, 'pengarang', 'Nama pengarang wajib diisi');
  wajib(b.penerbit, 'penerbit', 'Nama penerbit wajib diisi');

  wajib(b.isbn, 'isbn', 'ISBN wajib diisi');
  const isbn = teks(b.isbn).replace(/[-\s]/g, '');
  if (!/^\d{10}$|^\d{13}$/.test(isbn)) throw new GalatApi(422, 'ISBN harus terdiri dari 10 atau 13 digit', 'isbn');

  wajib(b.tahunTerbit, 'tahunTerbit', 'Tahun terbit wajib diisi');
  const tahun = bilanganBulat(b.tahunTerbit, 'tahunTerbit', 'Tahun terbit');
  if (tahun < 1900 || tahun > tahunIni) throw new GalatApi(422, 'Tahun terbit harus antara 1900 dan ' + tahunIni, 'tahunTerbit');

  wajib(b.idKategori, 'idKategori', 'Kategori wajib dipilih');
  if (!db.prepare('SELECT 1 FROM kategori WHERE id_kategori = ?').get(teks(b.idKategori))) {
    throw new GalatApi(422, 'Kategori tidak ditemukan', 'idKategori');
  }

  wajib(b.lokasiRak, 'lokasiRak', 'Lokasi rak wajib diisi');
  const rak = teks(b.lokasiRak).toUpperCase();
  if (!/^R-\d{2}-[A-Z]$/.test(rak)) throw new GalatApi(422, 'Format rak: R-00-A, contoh R-07-B', 'lokasiRak');

  wajib(b.jumlahTotal, 'jumlahTotal', 'Jumlah total wajib diisi');
  const total = bilanganBulat(b.jumlahTotal, 'jumlahTotal', 'Jumlah total');
  if (total < 1) throw new GalatApi(422, 'Jumlah total minimal 1 eksemplar', 'jumlahTotal');

  wajib(b.jumlahTersedia, 'jumlahTersedia', 'Jumlah tersedia wajib diisi');
  const tersedia = bilanganBulat(b.jumlahTersedia, 'jumlahTersedia', 'Jumlah tersedia');

  const dipinjam = idSaatIni ? jumlahBukuDipinjam(db, idSaatIni) : 0;
  if (total < dipinjam) {
    throw new GalatApi(422, 'Jumlah total (' + total + ') tidak boleh kurang dari ' + dipinjam + ' eksemplar yang sedang dipinjam.', 'jumlahTotal');
  }
  if (tersedia > total - dipinjam) {
    throw new GalatApi(422, 'Jumlah tersedia (' + tersedia + ') maksimal ' + (total - dipinjam) + ' eksemplar: total ' + total +
      ' dikurangi ' + dipinjam + ' yang sedang dipinjam.', 'jumlahTersedia');
  }

  const cover = teks(b.cover);
  if (cover && (!TIPE_SAMPUL.test(cover) || cover.length > BATAS_SAMPUL)) {
    throw new GalatApi(422, 'Sampul harus gambar PNG, JPEG, atau WebP berukuran maksimal 1 MB', 'cover');
  }

  const bentrok = db.prepare('SELECT judul FROM buku WHERE isbn = ? AND id_buku <> ?').get(isbn, idSaatIni || '');
  if (bentrok) throw new GalatApi(409, 'ISBN ini sudah terdaftar untuk "' + bentrok.judul + '".', 'isbn');

  return {
    judul: teks(b.judul), pengarang: teks(b.pengarang), penerbit: teks(b.penerbit), isbn,
    tahunTerbit: tahun, idKategori: teks(b.idKategori), lokasiRak: rak,
    jumlahTotal: total, jumlahTersedia: tersedia, cover, sinopsis: teks(b.sinopsis)
  };
}

function tambahBuku(db, badan) {
  return transaksi(db, () => {
    const v = validasiBuku(db, badan, null);
    const id = idBerikutnya(db, 'BK');
    db.prepare(
      'INSERT INTO buku (id_buku, isbn, judul, pengarang, penerbit, tahun_terbit, id_kategori, jumlah_total, ' +
      'jumlah_tersedia, lokasi_rak, cover, sinopsis) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
    ).run(id, v.isbn, v.judul, v.pengarang, v.penerbit, v.tahunTerbit, v.idKategori, v.jumlahTotal,
      v.jumlahTersedia, v.lokasiRak, v.cover, v.sinopsis);
    return cariBuku(db, id);
  });
}

function ubahBuku(db, id, badan) {
  return transaksi(db, () => {
    wajibAda(cariBuku(db, id), 'Buku tidak ditemukan.');
    const v = validasiBuku(db, badan, id);
    db.prepare(
      'UPDATE buku SET isbn = ?, judul = ?, pengarang = ?, penerbit = ?, tahun_terbit = ?, id_kategori = ?, ' +
      'jumlah_total = ?, jumlah_tersedia = ?, lokasi_rak = ?, cover = ?, sinopsis = ? WHERE id_buku = ?'
    ).run(v.isbn, v.judul, v.pengarang, v.penerbit, v.tahunTerbit, v.idKategori, v.jumlahTotal,
      v.jumlahTersedia, v.lokasiRak, v.cover, v.sinopsis, id);
    return cariBuku(db, id);
  });
}

function hapusBuku(db, id) {
  return transaksi(db, () => {
    const buku = wajibAda(cariBuku(db, id), 'Buku tidak ditemukan.');
    const dipinjam = jumlahBukuDipinjam(db, id);
    if (dipinjam > 0) {
      throw new GalatApi(409, '"' + buku.judul + '" masih dipinjam sebanyak ' + dipinjam + ' eksemplar dan tidak dapat dihapus.');
    }
    const riwayat = db.prepare('SELECT COUNT(DISTINCT id_pinjam) AS n FROM detail_peminjaman WHERE id_buku = ?').get(id).n;
    if (riwayat > 0) {
      throw new GalatApi(409, '"' + buku.judul + '" masih tercatat pada ' + riwayat + ' transaksi riwayat sehingga tidak dapat dihapus.');
    }
    db.prepare('DELETE FROM buku WHERE id_buku = ?').run(id);
    return { id };
  });
}

/* --- Anggota --------------------------------------------------------- */
function validasiAnggota(db, badan, idSaatIni) {
  const a = objek(badan);
  const tahunIni = new Date().getFullYear();

  wajib(a.nama, 'nama', 'Nama wajib diisi');
  if (teks(a.nama).length < 3) throw new GalatApi(422, 'Nama minimal 3 karakter', 'nama');
  wajib(a.nim, 'nim', 'NIM wajib diisi');
  if (!/^\d{9,15}$/.test(teks(a.nim))) throw new GalatApi(422, 'NIM harus 9 sampai 15 digit angka', 'nim');
  wajib(a.email, 'email', 'Surel wajib diisi');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(teks(a.email))) throw new GalatApi(422, 'Format surel tidak valid', 'email');
  wajib(a.telepon, 'telepon', 'Nomor telepon wajib diisi');
  if (!/^08\d{8,12}$/.test(teks(a.telepon))) throw new GalatApi(422, 'Nomor harus diawali 08 dan berisi 10 sampai 14 digit', 'telepon');
  wajib(a.jurusan, 'jurusan', 'Jurusan wajib dipilih');
  if (JURUSAN.indexOf(teks(a.jurusan)) === -1) throw new GalatApi(422, 'Jurusan tidak dikenal', 'jurusan');
  wajib(a.angkatan, 'angkatan', 'Angkatan wajib diisi');
  const angkatan = bilanganBulat(a.angkatan, 'angkatan', 'Angkatan');
  if (angkatan < 2015 || angkatan > tahunIni) throw new GalatApi(422, 'Angkatan harus antara 2015 dan ' + tahunIni, 'angkatan');
  const status = teks(a.status) || 'Aktif';
  if (STATUS_ANGGOTA.indexOf(status) === -1) throw new GalatApi(422, 'Status harus Aktif, Nonaktif, atau Diblokir', 'status');

  const bentrok = db.prepare('SELECT nama FROM anggota WHERE nim = ? AND id_anggota <> ?').get(teks(a.nim), idSaatIni || '');
  if (bentrok) throw new GalatApi(409, 'NIM ini sudah terdaftar atas nama ' + bentrok.nama + '.', 'nim');

  return {
    nama: teks(a.nama), nim: teks(a.nim), email: teks(a.email), telepon: teks(a.telepon),
    jurusan: teks(a.jurusan), angkatan, status
  };
}

function tambahAnggota(db, badan) {
  return transaksi(db, () => {
    const v = validasiAnggota(db, badan, null);
    const id = idBerikutnya(db, 'AG');
    db.prepare(
      'INSERT INTO anggota (id_anggota, nim, nama, email, telepon, jurusan, angkatan, tgl_daftar, status) ' +
      'VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
    ).run(id, v.nim, v.nama, v.email, v.telepon, v.jurusan, v.angkatan, aturan.hariIni(), v.status);
    return cariAnggota(db, id);
  });
}

function ubahAnggota(db, id, badan) {
  return transaksi(db, () => {
    wajibAda(cariAnggota(db, id), 'Anggota tidak ditemukan.');
    const v = validasiAnggota(db, badan, id);
    db.prepare(
      'UPDATE anggota SET nim = ?, nama = ?, email = ?, telepon = ?, jurusan = ?, angkatan = ?, status = ? WHERE id_anggota = ?'
    ).run(v.nim, v.nama, v.email, v.telepon, v.jurusan, v.angkatan, v.status, id);
    return cariAnggota(db, id);
  });
}

function hapusAnggota(db, id) {
  return transaksi(db, () => {
    const a = wajibAda(cariAnggota(db, id), 'Anggota tidak ditemukan.');
    const aktif = jumlahPinjamanAktif(db, id);
    if (aktif > 0) throw new GalatApi(409, a.nama + ' masih memiliki ' + aktif + ' pinjaman aktif dan tidak dapat dihapus.');
    const riwayat = db.prepare('SELECT COUNT(*) AS n FROM peminjaman WHERE id_anggota = ?').get(id).n;
    if (riwayat > 0) throw new GalatApi(409, a.nama + ' masih tercatat pada ' + riwayat + ' transaksi riwayat sehingga tidak dapat dihapus.');
    db.prepare('DELETE FROM anggota WHERE id_anggota = ?').run(id);
    return { id };
  });
}

/* --- Sirkulasi -------------------------------------------------------- */
function catatPeminjaman(db, badan, petugas) {
  const b = objek(badan);
  return transaksi(db, () => {
    const idAnggota = teks(b.idAnggota);
    const idBuku = teks(b.idBuku);
    const tglPinjam = teks(b.tglPinjam) || aturan.hariIni();

    if (!idAnggota) throw new GalatApi(422, 'Anggota wajib dipilih', 'anggota');
    if (!idBuku) throw new GalatApi(422, 'Buku wajib dipilih', 'buku');
    if (!tanggalValid(tglPinjam)) throw new GalatApi(422, 'Tanggal pinjam tidak valid (format YYYY-MM-DD)', 'tglPinjam');
    if (tglPinjam > aturan.hariIni()) throw new GalatApi(422, 'Tanggal pinjam tidak boleh di masa depan', 'tglPinjam');

    const a = cariAnggota(db, idAnggota);
    if (!a) throw new GalatApi(422, 'Anggota tidak ditemukan.', 'anggota');
    if (a.status !== 'Aktif') throw new GalatApi(422, 'Keanggotaan ' + a.nama + ' berstatus ' + a.status + '.', 'anggota');
    if (jumlahPinjamanAktif(db, idAnggota) >= aturan.MAKS_PINJAM) {
      throw new GalatApi(422, a.nama + ' sudah meminjam ' + aturan.MAKS_PINJAM + ' buku (batas maksimal).', 'anggota');
    }
    const buku = cariBuku(db, idBuku);
    if (!buku) throw new GalatApi(422, 'Buku tidak ditemukan.', 'buku');
    if (buku.jumlahTersedia < 1) throw new GalatApi(422, 'Stok "' + buku.judul + '" sedang habis.', 'buku');

    const idPinjam = idBerikutnya(db, 'PJ');
    db.prepare(
      'INSERT INTO peminjaman (id_pinjam, id_anggota, id_petugas, tgl_pinjam, tgl_jatuh_tempo, tgl_kembali, status) ' +
      "VALUES (?, ?, ?, ?, ?, NULL, 'Dipinjam')"
    ).run(idPinjam, idAnggota, petugas.id_petugas, tglPinjam, aturan.jatuhTempo(tglPinjam));
    db.prepare('INSERT INTO detail_peminjaman (id_detail, id_pinjam, id_buku, kondisi_kembali) VALUES (?, ?, ?, NULL)')
      .run(idBerikutnya(db, 'DT'), idPinjam, idBuku);
    db.prepare('UPDATE buku SET jumlah_tersedia = jumlah_tersedia - 1 WHERE id_buku = ?').run(idBuku);
    return cariPinjam(db, idPinjam);
  });
}

function prosesPengembalian(db, idPinjam, badan) {
  const b = badan && typeof badan === 'object' ? badan : {};
  return transaksi(db, () => {
    const pinjam = wajibAda(cariPinjam(db, idPinjam), 'Transaksi tidak ditemukan.');
    if (pinjam.tglKembali) {
      const dendaLama = peta.denda(db.prepare('SELECT * FROM denda WHERE id_pinjam = ?').get(idPinjam));
      return { pinjam, denda: dendaLama || null, sudahDikembalikan: true };
    }
    const tgl = teks(b.tglKembali) || aturan.hariIni();
    if (!tanggalValid(tgl)) throw new GalatApi(422, 'Tanggal kembali tidak valid (format YYYY-MM-DD)', 'tglKembali');
    if (tgl < pinjam.tglPinjam) throw new GalatApi(422, 'Tanggal kembali tidak boleh sebelum tanggal pinjam', 'tglKembali');

    db.prepare("UPDATE peminjaman SET tgl_kembali = ?, status = 'Dikembalikan' WHERE id_pinjam = ?").run(tgl, idPinjam);
    db.prepare("UPDATE detail_peminjaman SET kondisi_kembali = 'Baik' WHERE id_pinjam = ?").run(idPinjam);
    db.prepare(
      'UPDATE buku SET jumlah_tersedia = MIN(jumlah_total, jumlah_tersedia + 1) ' +
      'WHERE id_buku IN (SELECT id_buku FROM detail_peminjaman WHERE id_pinjam = ?)'
    ).run(idPinjam);

    const hitung = aturan.hitungDenda(pinjam.tglJatuhTempo, tgl);
    let denda = null;
    if (hitung.hariTerlambat > 0) {
      const idDenda = idBerikutnya(db, 'DN');
      db.prepare("INSERT INTO denda (id_denda, id_pinjam, hari_terlambat, nominal, status_bayar) VALUES (?, ?, ?, ?, 'Belum Lunas')")
        .run(idDenda, idPinjam, hitung.hariTerlambat, hitung.nominal);
      denda = cariDenda(db, idDenda);
    }
    return { pinjam: cariPinjam(db, idPinjam), denda };
  });
}

function bayarDenda(db, idDenda) {
  return transaksi(db, () => {
    wajibAda(cariDenda(db, idDenda), 'Denda tidak ditemukan.');
    db.prepare("UPDATE denda SET status_bayar = 'Lunas' WHERE id_denda = ?").run(idDenda);
    return cariDenda(db, idDenda);
  });
}

/* --- Laporan ---------------------------------------------------------- */
function laporan(db, query) {
  const dari = teks(query.dari);
  const sampai = teks(query.sampai);
  if (dari && !tanggalValid(dari)) throw new GalatApi(422, 'Parameter "dari" harus berformat YYYY-MM-DD', 'dari');
  if (sampai && !tanggalValid(sampai)) throw new GalatApi(422, 'Parameter "sampai" harus berformat YYYY-MM-DD', 'sampai');
  if (dari && sampai && dari > sampai) throw new GalatApi(422, 'Tanggal awal tidak boleh setelah tanggal akhir', 'dari');

  const baris = db.prepare(
    'SELECT p.*, a.nama AS nama_anggota, a.nim, b.judul, d.nominal, d.status_bayar ' +
    'FROM peminjaman p ' +
    'LEFT JOIN anggota a ON a.id_anggota = p.id_anggota ' +
    'LEFT JOIN detail_peminjaman dp ON dp.id_pinjam = p.id_pinjam ' +
    'LEFT JOIN buku b ON b.id_buku = dp.id_buku ' +
    'LEFT JOIN denda d ON d.id_pinjam = p.id_pinjam ' +
    "WHERE (? = '' OR p.tgl_pinjam >= ?) AND (? = '' OR p.tgl_pinjam <= ?) " +
    'ORDER BY p.tgl_pinjam DESC, p.id_pinjam DESC'
  ).all(dari, dari, sampai, sampai);

  const hari = aturan.hariIni();
  const transaksiLap = baris.map((r) => {
    const p = peta.peminjaman(r);
    return Object.assign(p, {
      namaAnggota: r.nama_anggota || '-', nim: r.nim || '-', judulBuku: r.judul || '-',
      kondisi: aturan.statusPinjam(p, hari), denda: r.nominal || 0, statusBayar: r.status_bayar || null
    });
  });

  return {
    periode: { dari: dari || null, sampai: sampai || null },
    ringkasan: {
      totalPeminjaman: transaksiLap.length,
      dikembalikan: transaksiLap.filter((t) => t.tglKembali).length,
      masihDipinjam: transaksiLap.filter((t) => !t.tglKembali).length,
      terlambat: transaksiLap.filter((t) => t.kondisi === 'Terlambat').length,
      totalDenda: transaksiLap.reduce((s, t) => s + t.denda, 0),
      dendaBelumLunas: transaksiLap.filter((t) => t.statusBayar === 'Belum Lunas').reduce((s, t) => s + t.denda, 0)
    },
    transaksi: transaksiLap
  };
}

function statistik(db) {
  const n = (sql) => db.prepare(sql).get().n;
  return {
    judulBuku: n('SELECT COUNT(*) AS n FROM buku'),
    eksemplar: n('SELECT COALESCE(SUM(jumlah_total), 0) AS n FROM buku'),
    tersedia: n('SELECT COALESCE(SUM(jumlah_tersedia), 0) AS n FROM buku'),
    anggotaAktif: n("SELECT COUNT(*) AS n FROM anggota WHERE status = 'Aktif'"),
    pinjamanAktif: n('SELECT COUNT(*) AS n FROM peminjaman WHERE tgl_kembali IS NULL'),
    terlambat: db.prepare('SELECT COUNT(*) AS n FROM peminjaman WHERE tgl_kembali IS NULL AND tgl_jatuh_tempo < ?').get(aturan.hariIni()).n,
    dendaBelumLunas: n("SELECT COALESCE(SUM(nominal), 0) AS n FROM denda WHERE status_bayar = 'Belum Lunas'")
  };
}

/* --- Reset data demo ------------------------------------------------- */
function resetData(db) {
  return transaksi(db, () => {
    kosongkan(db);
    isiSeed(db, { pertahankanPetugas: true });
    return snapshot(db);
  });
}

module.exports = {
  GalatApi, snapshot, semua, cariBuku, cariAnggota, cariPinjam,
  tambahBuku, ubahBuku, hapusBuku,
  tambahAnggota, ubahAnggota, hapusAnggota,
  catatPeminjaman, prosesPengembalian, bayarDenda,
  laporan, statistik, resetData
};
