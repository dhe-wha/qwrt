const test = require('node:test');
const assert = require('node:assert/strict');
const X = require('../web/xlsx-mini.js');

test('kolom: A, Z, AA, AF', () => {
  assert.deepEqual([0, 25, 26, 31].map(X.kolom), ['A', 'Z', 'AA', 'AF']);
});
test('crc32 cocok dengan nilai baku', () => {
  assert.equal(X.crc32(new TextEncoder().encode('123456789')), 0xCBF43926);
});
test('buatXlsx: berkas zip berisi lembar dengan teks ter-escape dan angka', () => {
  const b = X.buatXlsx({ nama: 'Nov/2026', baris: [['Nama', 'H'], ['<Ani & Co>', 17]], lebar: [20, 5], gaya: (r, c) => (r === 0 ? 2 : 0), beku: { baris: 1, kolom: 1 } });
  assert.deepEqual([...b.slice(0, 4)], [0x50, 0x4b, 0x03, 0x04]);
  const s = Buffer.from(b).toString('utf8');
  assert.ok(s.includes('&lt;Ani &amp; Co&gt;'));
  assert.ok(s.includes('<c r="B2"><v>17</v></c>'));
  assert.ok(s.includes('sheet name="Nov 2026"'));
  assert.ok(s.includes('state="frozen"'));
});
