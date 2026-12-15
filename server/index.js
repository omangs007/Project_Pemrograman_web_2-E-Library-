'use strict';
/* Titik masuk server. Konfigurasi lewat variabel lingkungan:
   PORT (baku 8123), HOST (baku 127.0.0.1), DB_PATH (baku server/data/elibrary.db). */
const path = require('node:path');
const { buatAplikasi } = require('./app');

const PORT = Number(process.env.PORT) || 8123;
const HOST = process.env.HOST || '127.0.0.1';
const DB_PATH = process.env.DB_PATH || path.join(__dirname, 'data', 'elibrary.db');

const app = buatAplikasi({ dbPath: DB_PATH, log: true });

app.server.listen(PORT, HOST, () => {
  console.log('E-Library berjalan di http://' + HOST + ':' + PORT + '/');
  console.log('Basis data SQLite: ' + DB_PATH);
});

function berhenti() {
  app.tutup();
  process.exit(0);
}
process.on('SIGINT', berhenti);
process.on('SIGTERM', berhenti);
