const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../web/cuti-logika.js');

test('hitungHari inklusif', () => assert.equal(L.hitungHari('2026-12-01', '2026-12-03'), 3));
test('hitungHari sehari', () => assert.equal(L.hitungHari('2026-12-01', '2026-12-01'), 1));
test('hitungHari terbalik null', () => assert.equal(L.hitungHari('2026-12-05', '2026-12-01'), null));
test('hitungHari lintas bulan', () => assert.equal(L.hitungHari('2026-11-29', '2026-12-02'), 4));
test('hitungHari kosong null', () => assert.equal(L.hitungHari('', '2026-12-02'), null));
test('saring nik', () => assert.deepEqual(
  L.saringStaf([{ nama: 'Ani', no_karyawan: 'A1', nik: '123' }, { nama: 'Budi', no_karyawan: 'B2', nik: '999' }], '99').map(s => s.nama),
  ['Budi']));
test('saring nik null aman', () => assert.equal(L.saringStaf([{ nama: 'Ani', no_karyawan: 'A1', nik: null }], 'ani').length, 1));
test('saring kata kosong semua', () => assert.equal(L.saringStaf([{ nama: 'Ani' }, { nama: 'Budi' }], '  ').length, 2));
test('tahunan melebihi sisa ditolak', () =>
  assert.equal(L.periksaPengajuan({ type_cuti: 'Tahunan', mulai: '2026-12-01', sampai: '2026-12-05', sisa: 3 }).ok, false));
test('tahunan dalam sisa diterima', () => {
  const r = L.periksaPengajuan({ type_cuti: 'Tahunan', mulai: '2026-12-01', sampai: '2026-12-03', sisa: 3 });
  assert.equal(r.ok, true); assert.equal(r.jumlah_hari, 3);
});
test('menikah tidak dibatasi sisa', () =>
  assert.equal(L.periksaPengajuan({ type_cuti: 'Menikah', mulai: '2026-12-01', sampai: '2026-12-03', sisa: 0 }).ok, true));
test('sisa null dianggap 0', () =>
  assert.equal(L.periksaPengajuan({ type_cuti: 'Tahunan', mulai: '2026-12-01', sampai: '2026-12-01', sisa: null }).ok, false));
test('tanggal terbalik ditolak', () =>
  assert.equal(L.periksaPengajuan({ type_cuti: 'Duka', mulai: '2026-12-05', sampai: '2026-12-01', sisa: 5 }).ok, false));
test('tipe tak dikenal ditolak', () =>
  assert.equal(L.periksaPengajuan({ type_cuti: 'Liburan', mulai: '2026-12-01', sampai: '2026-12-01', sisa: 5 }).ok, false));
test('formatTanggal', () => assert.equal(L.formatTanggal('2026-12-06'), '06 Des 2026'));
test('formatTanggal kosong', () => assert.equal(L.formatTanggal(null), '-'));
test('TIPE_CUTI sama dengan check di SQL', () =>
  assert.deepEqual(L.TIPE_CUTI, ['Tahunan', 'Melahirkan', 'Menikah', 'Duka', 'Lainnya']));

test('ambilSemua menggabung semua halaman (melewati batas 1000 baris PostgREST)', async () => {
  const total = 2345, ukuran = 1000, diminta = [];
  const ambilHalaman = async (dari, sampai) => {
    diminta.push([dari, sampai]);
    const n = Math.max(0, Math.min(sampai, total - 1) - dari + 1);
    return { data: Array.from({ length: n }, (_, i) => dari + i), error: null };
  };
  const r = await L.ambilSemua(ambilHalaman, ukuran);
  assert.equal(r.error, null);
  assert.equal(r.data.length, total);
  assert.equal(r.data[total - 1], total - 1);
  assert.deepEqual(diminta, [[0, 999], [1000, 1999], [2000, 2999]]);
});
test('ambilSemua berhenti dan meneruskan galat', async () => {
  const r = await L.ambilSemua(async () => ({ data: null, error: { message: 'putus' } }), 1000);
  assert.equal(r.error.message, 'putus');
});
test('ambilSemua tepat kelipatan ukuran berhenti di halaman kosong', async () => {
  let panggil = 0;
  const r = await L.ambilSemua(async (dari) => { panggil++; return { data: dari < 2000 ? new Array(1000).fill(1) : [], error: null }; }, 1000);
  assert.equal(r.data.length, 2000); assert.equal(panggil, 3);
});
