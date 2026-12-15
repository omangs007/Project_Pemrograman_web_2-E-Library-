/* Jembatan antara halaman dan sumber data.
   Mode "server": aplikasi dibuka lewat backend Node (npm start di folder server),
   data dibaca dan ditulis ke basis data SQLite melalui REST API /api.
   Mode "lokal": backend tidak ditemukan (mis. demo statis di Vercel), data
   tetap disimpan di localStorage seperti sebelumnya.
   Seluruh operasi tulis mengembalikan Promise di kedua mode, sehingga kode
   halaman cukup ditulis sekali. Pembacaan tetap sinkron lewat cache Store. */
var Api = (function () {
  var KEY_SESI = 'elibrary.session';
  var BATAS_WAKTU_MS = 3000;
  var SANDI_DEMO = 'admin123';   // hanya untuk mode lokal tanpa backend

  var bisaHttp = typeof location !== 'undefined' && /^https?:$/.test(location.protocol || '') &&
    typeof fetch === 'function';
  var janjiMode = null;
  var mode = bisaHttp ? null : 'lokal';

  function token() {
    try {
      var s = JSON.parse(localStorage.getItem(KEY_SESI) || 'null');
      return s && typeof s.token === 'string' ? s.token : null;
    } catch (e) { return null; }
  }

  function galat(pesan, status, field) {
    var e = new Error(pesan);
    e.status = status || 0;
    e.field = field || null;
    return e;
  }

  /* Memanggil endpoint API. Galat HTTP diubah menjadi Error berisi
     pesan dari server, kode status, dan nama field yang bermasalah. */
  function minta(metode, jalur, badan) {
    var header = { Accept: 'application/json' };
    var t = token();
    if (t) header.Authorization = 'Bearer ' + t;
    if (badan !== undefined) header['Content-Type'] = 'application/json';
    return fetch('/api' + jalur, {
      method: metode,
      headers: header,
      body: badan === undefined ? undefined : JSON.stringify(badan)
    }).catch(function () {
      throw galat('Server tidak dapat dihubungi. Periksa apakah backend masih berjalan.', 0);
    }).then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (data) {
        if (!res.ok) throw galat(data.galat || 'Permintaan gagal (HTTP ' + res.status + ').', res.status, data.field);
        return data;
      });
    });
  }

  /* Mendeteksi backend satu kali per halaman lewat /api/health. */
  function deteksiMode() {
    if (mode) return Promise.resolve(mode);
    if (janjiMode) return janjiMode;
    var pengendali = typeof AbortController === 'function' ? new AbortController() : null;
    var timer = setTimeout(function () { if (pengendali) pengendali.abort(); }, BATAS_WAKTU_MS);
    janjiMode = fetch('/api/health', { headers: { Accept: 'application/json' }, signal: pengendali ? pengendali.signal : undefined })
      .then(function (res) { return res.ok ? res.json() : null; })
      .then(function (data) { return data && data.status === 'ok' ? 'server' : 'lokal'; })
      .catch(function () { return 'lokal'; })
      .then(function (m) { clearTimeout(timer); mode = m; return m; });
    return janjiMode;
  }

  function modeServer() { return mode === 'server'; }

  /* Memuat data ke cache Store. Di mode server, snapshot diambil dari basis data. */
  function muat() {
    return deteksiMode().then(function (m) {
      if (m === 'lokal') { Store.init(); return m; }
      return minta('GET', '/db').then(function (snap) { Store.pakaiSnapshot(snap); return m; });
    });
  }

  function segarkan(hasil) {
    return minta('GET', '/db').then(function (snap) { Store.pakaiSnapshot(snap); return hasil; });
  }

  // Menjalankan operasi tulis: server lalu muat ulang cache, atau Store lokal.
  function tulis(lokal, server) {
    if (modeServer()) return server().then(segarkan);
    return new Promise(function (resolve) { resolve(lokal()); });
  }

  function koleksi(nama, jalur) {
    return {
      create: function (obj) {
        return tulis(function () { return Store[nama].create(obj); },
          function () { return minta('POST', jalur, obj); });
      },
      update: function (id, patch) {
        return tulis(function () { return Store[nama].update(id, patch); },
          function () {
            var lama = Store[nama].find(id) || {};
            return minta('PUT', jalur + '/' + encodeURIComponent(id), Object.assign({}, lama, patch));
          });
      },
      remove: function (id) {
        return tulis(function () { return Store[nama].remove(id); },
          function () { return minta('DELETE', jalur + '/' + encodeURIComponent(id)).then(function () { return true; }); });
      }
    };
  }

  function pinjam(opsi) {
    return tulis(function () { return Store.rules.catatPeminjaman(opsi); },
      function () {
        return minta('POST', '/peminjaman', { idAnggota: opsi.idAnggota, idBuku: opsi.idBuku, tglPinjam: opsi.tglPinjam });
      });
  }

  function kembali(idPinjam, tglKembali) {
    return tulis(function () { return Store.rules.prosesPengembalian(idPinjam, tglKembali); },
      function () { return minta('POST', '/peminjaman/' + encodeURIComponent(idPinjam) + '/kembali', { tglKembali: tglKembali }); });
  }

  function reset() {
    return tulis(function () { return Store.reset(); },
      function () { return minta('POST', '/reset'); });
  }

  /* Masuk. Mengembalikan objek petugas (beserta token di mode server)
     atau null bila kredensial tidak cocok. */
  function masuk(email, sandi) {
    return deteksiMode().then(function (m) {
      if (m === 'server') {
        return minta('POST', '/auth/login', { email: email, sandi: sandi })
          .then(function (data) { return Object.assign({}, data.petugas, { token: data.token }); })
          .catch(function (e) { if (e.status === 401) return null; throw e; });
      }
      Store.init();
      var p = Store.petugas.all().find(function (x) { return x.email.toLowerCase() === String(email).toLowerCase(); });
      return p && sandi === SANDI_DEMO ? p : null;
    });
  }

  /* Mencabut token di server. Galat diabaikan: sesi lokal tetap dihapus. */
  function keluar() {
    if (!token() || !bisaHttp) return Promise.resolve();
    return fetch('/api/auth/logout', {
      method: 'POST', keepalive: true,
      headers: { Authorization: 'Bearer ' + token(), 'Content-Type': 'application/json' }, body: '{}'
    }).catch(function () {}).then(function () {});
  }

  return {
    deteksiMode: deteksiMode,
    modeServer: modeServer,
    minta: minta,
    muat: muat,
    masuk: masuk,
    keluar: keluar,
    buku: koleksi('buku', '/buku'),
    anggota: koleksi('anggota', '/anggota'),
    pinjam: pinjam,
    kembali: kembali,
    reset: reset
  };
})();
