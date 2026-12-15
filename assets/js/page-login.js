/* Halaman masuk. Bila backend berjalan, kredensial diperiksa server
   (kata sandi ter-hash di basis data) dan sesi memakai token. Tanpa backend,
   autentikasi disimulasikan di sisi klien dengan kata sandi demo. */
(function () {
  Layout.initTheme();

  // Sudah punya sesi aktif? Langsung ke dashboard.
  if (Layout.sesi()) { window.location.href = 'pages/dashboard.html'; return; }

  var form = document.getElementById('formMasuk');
  var inputSandi = document.getElementById('sandi');
  var tombolMasuk = form.querySelector('button[type="submit"]');
  var memproses = false;

  // Deteksi backend sejak awal agar klik pertama tidak menunggu.
  Api.deteksiMode();

  var SKEMA = {
    email: [UI.rules.wajib('Alamat surel wajib diisi'), UI.rules.email('Format surel tidak valid')],
    sandi: [UI.rules.wajib('Kata sandi wajib diisi'), UI.rules.minLen(6, 'Kata sandi minimal 6 karakter')]
  };

  UI.pasangValidasiBlur(form, SKEMA);

  document.getElementById('lihatSandi').addEventListener('click', function () {
    var tampil = inputSandi.type === 'password';
    inputSandi.type = tampil ? 'text' : 'password';
    this.setAttribute('aria-label', tampil ? 'Sembunyikan kata sandi' : 'Perlihatkan kata sandi');
  });

  function selesai() {
    memproses = false;
    if (tombolMasuk) tombolMasuk.disabled = false;
  }

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    if (memproses || !UI.validateForm(form, SKEMA).valid) return;
    memproses = true;
    if (tombolMasuk) tombolMasuk.disabled = true;

    var email = form.email.value.trim().toLowerCase();
    Api.masuk(email, form.sandi.value).then(function (petugas) {
      if (!petugas) {
        selesai();
        UI.tandaiGalat(inputSandi, 'Surel atau kata sandi tidak cocok.');
        UI.toast('Gagal masuk. Periksa kembali kredensial Anda.', 'bad');
        return;
      }
      Layout.masuk(petugas);
      UI.toast('Selamat datang, ' + petugas.nama.split(' ')[0] + '!', 'ok');
      setTimeout(function () { window.location.href = 'pages/dashboard.html'; }, 500);
    }, function (err) {
      selesai();
      UI.toast(err.message || 'Gagal masuk. Silakan coba lagi.', 'bad');
    });
  });
})();
