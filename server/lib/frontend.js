'use strict';
/* Memuat modul data dan aturan bisnis milik frontend ke dalam Node.
   Seed dan rumus sirkulasi (masa pinjam, denda, jatuh tempo) hanya ditulis
   sekali di assets/js; server memakai berkas yang sama agar keduanya tidak
   pernah berselisih. */
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const AKAR_JS = path.join(__dirname, '..', '..', 'assets', 'js');

function muat() {
  const ctx = vm.createContext({ console });
  ['data.js', 'store.js'].forEach((nama) => {
    vm.runInContext(fs.readFileSync(path.join(AKAR_JS, nama), 'utf8'), ctx, { filename: nama });
  });
  return { Data: ctx.Data, aturan: ctx.Store.rules };
}

const { Data, aturan } = muat();

module.exports = { Data, aturan };
