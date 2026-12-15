const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../web/cuti-logika.js');
const T = require('../web/surat-transport.js');
const Kop = require('../web/kop-surat.js');

test('jatuh tempo dokumen = ulang tahun masa kerja yang ditutup, dikurangi sehari (contoh template)', () =>
  assert.equal(L.jatuhTempoDokumen('2023-12-11', '2026-11-25'), '2026-12-10'));
test('jatuh tempo dokumen: surat telat (masih jendela ultah yang sama)', () =>
  assert.equal(L.jatuhTempoDokumen('2023-12-11', '2027-06-01'), '2026-12-10'));
test('jatuh tempo dokumen: 90 hari sebelum ultah berikutnya pindah ke ultah itu', () => {
  assert.equal(L.jatuhTempoDokumen('2023-12-11', '2027-09-12'), '2027-12-10');
  assert.equal(L.jatuhTempoDokumen('2023-12-11', '2027-09-11'), '2026-12-10');
});
test('jatuh tempo dokumen: tahun pertama & tanpa tanggal', () => {
  assert.equal(L.jatuhTempoDokumen('2025-03-01', '2025-04-01'), '2026-02-28');
  assert.equal(L.jatuhTempoDokumen(null, '2026-01-01'), null);
});

test('tglPanjang', () => { assert.equal(T.tglPanjang('2023-12-11'), '11 Desember 2023'); assert.equal(T.tglPanjang(''), ''); });
test('usia tahun & bulan', () => {
  assert.equal(T.usia('2000-10-02', '2026-11-25'), '26 Thn');
  assert.equal(T.usia('2023-11-07', '2026-11-25'), '3 Thn');
  assert.equal(T.usia('2026-05-26', '2026-11-25'), '5 Bln');
  assert.equal(T.usia('2027-01-01', '2026-11-25'), '');
});

test('baris keluarga: pasangan dulu, anak urut lahir, minimal 3 baris anak', () => {
  const r = T.barisKeluarga([{ hubungan: 'Anak', nama: 'B', tgl_lahir: '2020-01-01' }, { hubungan: 'Istri', nama: 'I' },
    { hubungan: 'Anak', nama: 'A', tgl_lahir: '2018-01-01' }], 'Laki-laki');
  assert.deepEqual(r.map(k => k.hubungan + ':' + (k.nama || '')), ['Istri:I', 'Anak:A', 'Anak:B', 'Anak:']);
});
test('baris keluarga kosong: staf perempuan → Suami + 3 Anak', () =>
  assert.deepEqual(T.barisKeluarga([], 'Perempuan').map(k => k.hubungan), ['Suami', 'Anak', 'Anak', 'Anak']));
test('baris keluarga: 4 anak semua tampil', () =>
  assert.equal(T.barisKeluarga([1, 2, 3, 4].map(i => ({ hubungan: 'Anak', nama: 'A' + i }))).length, 5));

const contoh = pt => T.nilaiTransport({
  dok: { nomor_surat: '1/X/TPCT', tanggal_surat: '2026-11-25', asal_rekrut: '' },
  staf: { nama: 'Ani <b>', perusahaan: pt, departemen: 'Pabrik', jabatan: 'Asisten', status_pajak: 'M1', tgl_join: '2023-12-11', kabupaten: 'Gorontalo' },
  keluarga: [], ttd: { direktur: { nama: 'Dir' } } });

test('nilai: asal rekrut bawaan kabupaten, kota per PT, jatuh tempo', () => {
  const n = contoh('BTL');
  assert.equal(n.asalRekrut, 'Gorontalo'); assert.equal(n.kota, 'Popayato Timur'); assert.equal(n.jatuhTempo, '10 Desember 2026');
  assert.equal(n.statusKeluarga, 'K1'); assert.equal(n.bagian, 'Pabrik');
});
test('html: kop BJA berlogo + footer + watermark; BTL kop teks tanpa footer', () => {
  const bja = T.htmlTransport(contoh('BJA')), btl = T.htmlTransport(contoh('BTL'));
  assert.match(bja, /class="a4-page pt-bja"/); assert.match(bja, /st-logo/); assert.match(bja, /st-foot/); assert.match(bja, /<img class="wm-halaman"/);
  assert.match(btl, /class="a4-page pt-btl"/); assert.match(btl, /PT Banyan Tumbuh Lestari/);
  assert.doesNotMatch(btl, /class="st-foot"/); assert.doesNotMatch(btl, /<img class="wm-halaman"/);
});
test('html: nama di-escape, isian kosong ditandai', () => {
  const h = T.htmlTransport(contoh('IGL'));
  assert.match(h, /Ani &lt;b&gt;/); assert.doesNotMatch(h, /Ani <b>/);
  assert.match(h, /class="kosong"/);   // nama HR Dept Head belum ada
  assert.match(h, /Lemito, 25 November 2026/);
});
test('PT tak dikenal jatuh ke kop BJA', () => assert.equal(Kop.kelasPt('XYZ'), 'pt-bja'));

test('status keluarga dari data keluarga bila status_pajak Bioku kosong (format form lama: TK tanpa anak)', () => {
  assert.equal(T.statusDariKeluarga([{ hubungan: 'Istri', nama: 'I' }, { hubungan: 'Anak', nama: 'A' }, { hubungan: 'anak', nama: 'B' }]), 'K2');
  assert.equal(T.statusDariKeluarga([{ hubungan: 'Suami', nama: 'S' }]), 'K0');
  assert.equal(T.statusDariKeluarga([]), 'TK');
  assert.equal(T.statusDariKeluarga([{ hubungan: 'Anak', nama: '' }]), 'TK');
  assert.equal(T.statusDariKeluarga([{ hubungan: 'Istri', nama: 'I' }, ...[1, 2, 3, 4].map(i => ({ hubungan: 'Anak', nama: 'A' + i }))]), 'K3');
  const n = s => T.nilaiTransport({ dok: { tanggal_surat: '2026-11-25' }, staf: { status_pajak: s, tgl_join: '2023-12-11' },
    keluarga: [{ hubungan: 'Istri', nama: 'I' }], ttd: {} }).statusKeluarga;
  assert.equal(n(''), 'K0'); assert.equal(n(null), 'K0'); assert.equal(n('K3'), 'K3'); assert.equal(n('M2'), 'K2'); assert.equal(n('S0'), 'TK');
});
test('asal rekrut: dokumen > staf (Data Staf) > kabupaten', () => {
  const a = (dok, staf) => T.nilaiTransport({ dok: { tanggal_surat: '2026-11-25', ...dok }, staf, keluarga: [], ttd: {} }).asalRekrut;
  assert.equal(a({ asal_rekrut: 'Jakarta' }, { asal_rekrut: 'Medan', kabupaten: 'Simalungun' }), 'Jakarta');
  assert.equal(a({}, { asal_rekrut: 'Medan', kabupaten: 'Simalungun' }), 'Medan');
  assert.equal(a({}, { kabupaten: 'Simalungun' }), 'Simalungun');
});
test('status keluarga: penimpa Data Staf menang atas status pajak & hitungan keluarga', () =>
  assert.equal(T.nilaiTransport({ dok: { tanggal_surat: '2026-11-25' }, staf: { status_keluarga: 'K3', status_pajak: 'S0' }, keluarga: [], ttd: {} }).statusKeluarga, 'K3'));
test('anak 21 tahun ke atas dicoret, kecuali kuliah/sekolah sampai 25 tahun', () => {
  const c = (lahir, kuliah, hubungan = 'Anak') => T.anakDicoret({ hubungan, nama: 'A', tgl_lahir: lahir, kuliah }, '2025-12-01');
  assert.equal(c('2004-12-02'), false);           // 20 th
  assert.equal(c('2004-12-01'), true);            // tepat 21 th
  assert.equal(c('2003-12-03', true), false);     // 21 th kuliah
  assert.equal(c('2000-12-01', true), false);     // 25 th kuliah
  assert.equal(c('1999-05-09', true), true);      // 26 th kuliah
  assert.equal(c('1970-01-01', false, 'Istri'), false);
  const h = T.htmlTransport(T.nilaiTransport({ dok: { tanggal_surat: '2025-12-01' }, staf: { perusahaan: 'BJA' },
    keluarga: [{ hubungan: 'Anak', nama: 'Tua', tgl_lahir: '1999-05-09' }, { hubungan: 'Anak', nama: 'Muda', tgl_lahir: '2008-11-15' }], ttd: {} }));
  assert.match(h, /<td class="coret">Tua<\/td>/); assert.match(h, /<td>Muda<\/td>/);
});
