'use strict';
/* Kata sandi di-hash dengan scrypt bawaan Node; token sesi acak 32 bita
   dan hanya hash SHA-256-nya yang disimpan di basis data. */
const crypto = require('node:crypto');

const MASA_SESI_MS = 8 * 60 * 60 * 1000;   // 8 jam, satu shift kerja

function hashSandi(sandi) {
  const garam = crypto.randomBytes(16);
  const hasil = crypto.scryptSync(String(sandi), garam, 64);
  return garam.toString('hex') + ':' + hasil.toString('hex');
}

function cocokSandi(sandi, tersimpan) {
  const [garamHex, hashHex] = String(tersimpan || '').split(':');
  if (!garamHex || !hashHex) return false;
  const harapan = Buffer.from(hashHex, 'hex');
  const hasil = crypto.scryptSync(String(sandi), Buffer.from(garamHex, 'hex'), harapan.length);
  return crypto.timingSafeEqual(hasil, harapan);
}

function hashToken(token) {
  return crypto.createHash('sha256').update(String(token)).digest('hex');
}

function buatSesi(db, idPetugas) {
  const token = crypto.randomBytes(32).toString('hex');
  const kedaluwarsa = Date.now() + MASA_SESI_MS;
  db.prepare('DELETE FROM sesi WHERE kedaluwarsa < ?').run(Date.now());
  db.prepare('INSERT INTO sesi (hash_token, id_petugas, kedaluwarsa) VALUES (?, ?, ?)')
    .run(hashToken(token), idPetugas, kedaluwarsa);
  return { token, kedaluwarsa };
}

/* Mengembalikan baris petugas pemilik token, atau null bila token
   tidak dikenal maupun sudah kedaluwarsa. */
function petugasDariToken(db, token) {
  if (!token) return null;
  const baris = db.prepare(
    'SELECT p.* FROM sesi s JOIN petugas p ON p.id_petugas = s.id_petugas ' +
    'WHERE s.hash_token = ? AND s.kedaluwarsa > ?'
  ).get(hashToken(token), Date.now());
  return baris || null;
}

function hapusSesi(db, token) {
  db.prepare('DELETE FROM sesi WHERE hash_token = ?').run(hashToken(token));
}

module.exports = { hashSandi, cocokSandi, buatSesi, petugasDariToken, hapusSesi, MASA_SESI_MS };
