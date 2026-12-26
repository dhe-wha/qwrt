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
test('formatTanggal', () => assert.equal(L.formatTanggal('2026-12-06'), '06 Des 2026'));
test('formatTanggal kosong', () => assert.equal(L.formatTanggal(null), '-'));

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

const WEB = [{ id: 7, no_karyawan: 'S1', staf: { nama: 'Ani', nik: 'N1' }, tgl_pengajuan: '2026-12-01', type_cuti: 'CT',
  mulai: '2026-12-21', sampai: '2026-12-22', jumlah_hari: 2, keterangan: 'x', delegasi: null, status: 'draft' },
  { id: 8, no_karyawan: 'S1', staf: { nama: 'Ani', nik: 'N1' }, tgl_pengajuan: '2026-12-02', type_cuti: 'P21',
  mulai: '2026-12-01', sampai: '2026-12-01', jumlah_hari: 1, keterangan: null, delegasi: null, status: 'dicetak' }];
const TIPEN = k => ({ CT: 'CT - CUTI TAHUNAN', P21: 'P21 - IZIN KARYAWAN SENDIRI NIKAH' }[k]);
const BIOKU = [
  { id: 101, no_karyawan: 'S1', tgl_pengajuan: '2026-05-12', kode_tipe: 'CT', nama_tipe: 'Cuti Tahunan',
    mulai: '2026-06-05', sampai: '2026-06-06', jumlah_hari: 2, keterangan: 'y', delegasi: 'Budi', status: 'riwayat' },
  { id: 102, no_karyawan: 'S2', tgl_pengajuan: '2025-11-01', kode_tipe: 'XX', nama_tipe: 'XX',
    mulai: null, sampai: null, jumlah_hari: 0, keterangan: null, delegasi: null, status: 'batal' },
];
const STAF = new Map([['S1', { nama: 'Ani', nik: 'N1' }], ['S2', { nama: 'Budi', nik: null }]]);

test('gabung: web + bioku, urut tanggal diajukan terbaru', () => {
  const r = L.gabungPengajuan(WEB, BIOKU, STAF, TIPEN);
  assert.deepEqual(r.map(x => x.sumber + x.id), ['web8', 'web7', 'bioku101', 'bioku102']);
});
test('gabung: pengajuan web yang belum batal bisa dibatalkan & diedit; Bioku tidak', () => {
  const r = L.gabungPengajuan(WEB, BIOKU, STAF, TIPEN);
  assert.deepEqual(r.map(x => [x.bisaBatal, x.bisaEdit]), [[true, true], [true, true], [false, false], [false, false]]);
});
test('gabung: label status dan nama tipe dari master', () => {
  const r = L.gabungPengajuan(WEB, BIOKU, STAF, TIPEN);
  assert.deepEqual(r.map(x => [x.tipe, x.statusLabel, x.batal]),
    [['P21 - IZIN KARYAWAN SENDIRI NIKAH', 'Dicetak', false], ['CT - CUTI TAHUNAN', 'Draft', false],
     ['Cuti Tahunan', 'Riwayat', false], ['XX', 'Batal', true]]);
});
test('gabung: nama staf riwayat Bioku diambil dari data staf', () => {
  const r = L.gabungPengajuan(WEB, BIOKU, STAF, TIPEN);
  assert.equal(r[3].nama, 'Budi');
});
test('saringDaftar: tahun memakai tgl pengajuan, bukan mulai', () => {
  const r = L.gabungPengajuan(WEB, BIOKU, STAF, TIPEN);
  assert.deepEqual(L.saringDaftar(r, { tahun: '2025', status: '', cari: '' }).map(x => x.id), [102]);
  const lintas = L.gabungPengajuan([{ ...WEB[0], id: 9, tgl_pengajuan: '2026-12-22', mulai: '2027-01-02', sampai: '2027-01-04' }], [], STAF, TIPEN);
  assert.deepEqual(L.saringDaftar(lintas, { tahun: '2026' }).map(x => x.id), [9]);
  assert.deepEqual(L.saringDaftar(lintas, { tahun: '2027' }).map(x => x.id), []);
});
test('saringDaftar: tahun memakai mulai bila tgl pengajuan kosong', () => {
  const r = L.gabungPengajuan([{ ...WEB[0], id: 10, tgl_pengajuan: null }], [], STAF, TIPEN);
  assert.deepEqual(L.saringDaftar(r, { tahun: '2026' }).map(x => x.id), [10]);
});
test('saringDaftar: status aktif = semua yang tidak batal, dari kedua sumber', () => {
  const r = L.gabungPengajuan(WEB, BIOKU, STAF, TIPEN);
  assert.deepEqual(L.saringDaftar(r, { tahun: '', status: 'aktif', cari: '' }).map(x => x.id), [8, 7, 101]);
});
test('saringDaftar: cari nama dan sumber', () => {
  const r = L.gabungPengajuan(WEB, BIOKU, STAF, TIPEN);
  assert.deepEqual(L.saringDaftar(r, { tahun: '', status: '', cari: 'ani', sumber: 'bioku' }).map(x => x.id), [101]);
});

// ---------- penimpa data staf dari web (staf_web) ----------
const STAF_B = [{ no_karyawan: 'S1', nama: 'Ani', status: 'Aktif', jabatan: 'Staff', departemen: 'HR', atasan_1_nama: 'Budi', atasan_2_nama: null, tgl_join: '2020-01-06' },
                { no_karyawan: 'S2', nama: 'Beni', status: 'Aktif', jabatan: 'Admin', departemen: 'FIN', atasan_1_nama: null, atasan_2_nama: null, tgl_join: '2021-02-01' }];
test('terapkanStafWeb: nilai web menimpa, kolom null ikut Bioku, asli dicatat', () => {
  const r = L.terapkanStafWeb(STAF_B, [{ no_karyawan: 'S1', status: 'Non Aktif', jabatan: null, departemen: 'GA', atasan_1_nama: null, atasan_2_nama: null, tgl_join: null }]);
  assert.deepEqual([r[0].status, r[0].jabatan, r[0].departemen], ['Non Aktif', 'Staff', 'GA']);
  assert.deepEqual(r[0]._web, ['status', 'departemen']);
  assert.deepEqual(r[0]._asli, { status: 'Aktif', departemen: 'HR' });
  assert.deepEqual(r[1]._web, []);
  assert.equal(STAF_B[0].status, 'Aktif', 'data Bioku tidak boleh berubah');
});
test('penimpaDari: hanya yang berbeda dari Bioku disimpan; sama/kosong = ikut Bioku', () => {
  const p = L.penimpaDari(STAF_B[0], { status: 'Aktif', jabatan: ' Kepala ', departemen: '', atasan_1_nama: 'Budi', atasan_2_nama: 'Cici', tgl_join: '2020-01-06' });
  assert.deepEqual(p.row, { no_karyawan: 'S1', status: null, jabatan: 'Kepala', departemen: null, atasan_1_nama: null, atasan_2_nama: 'Cici', tgl_join: null, tgl_diangkat: null,
    no_bpjs_tk: null, no_bpjs_kes: null, no_inhealth: null, asal_rekrut: null, status_keluarga: null });
  assert.equal(p.kosong, false);
  assert.equal(L.penimpaDari(STAF_B[0], { status: 'Aktif', jabatan: 'Staff', departemen: 'HR', atasan_1_nama: 'Budi', atasan_2_nama: '', tgl_join: '2020-01-06' }).kosong, true);
});

// ---------- Monitoring Dokumen ----------
test('statusDokumen: Dibuat sampai tanggal kirim/ajukan terisi; kata mengikuti jenis', () => {
  assert.equal(L.statusDokumen({ jenis: 'F-TPCT', tgl_kirim: null }), 'Dibuat');
  assert.equal(L.statusDokumen({ jenis: 'F-TPCT', tgl_kirim: '2026-01-05' }), 'Dikirim');
  assert.equal(L.statusDokumen({ jenis: 'F-KCPK', tgl_kirim: '2026-01-05' }), 'Diajukan');
  assert.equal(L.statusDokumen({ jenis: 'F-TSRS', tgl_kirim: '2026-01-05' }), 'Diajukan');
});
test('saringDokumen: per jenis, tahun (tanggal surat / dibuat), status, cari nama/nomor surat', () => {
  const staf = new Map([['S1', { nama: 'Ani', nik: '11' }], ['S2', { nama: 'Budi', nik: '22' }]]);
  const d = [
    { id: 1, jenis: 'F-TPCT', no_karyawan: 'S1', nomor_surat: '001/F-TPCT', tanggal_surat: '2026-01-02', tgl_kirim: '2026-01-05' },
    { id: 2, jenis: 'F-TPCT', no_karyawan: 'S2', nomor_surat: null, tanggal_surat: null, tgl_dibuat: '2025-12-30', tgl_kirim: null },
    { id: 3, jenis: 'F-TSRS', no_karyawan: 'S1', nomor_surat: '002/F-TSRS', tanggal_surat: '2026-01-08' },
  ];
  const ids = o => L.saringDokumen(d, o, staf).map(x => x.id);
  assert.deepEqual(ids({ jenis: 'F-TPCT' }), [1, 2]);
  assert.deepEqual(ids({ jenis: 'F-TPCT', tahun: '2025' }), [2]);
  assert.deepEqual(ids({ jenis: 'F-TPCT', status: 'Dibuat' }), [2]);
  assert.deepEqual(ids({ jenis: 'F-TPCT', cari: 'budi' }), [2]);
  assert.deepEqual(ids({ jenis: 'F-TSRS', cari: '002/F' }), [3]);
});

// ---------- jatuh tempo Transport Cuti ----------
const jt = (join, dok, hari, status = 'Aktif') =>
  L.jatuhTempoTransport([{ no_karyawan: 'A', tgl_join: join, status }], dok.map(t => ({ jenis: 'F-TPCT', no_karyawan: 'A', tanggal_surat: t })), hari)[0];
test('ulangTahun biasa & 29 Feb', () => {
  assert.equal(L.ulangTahun('2022-02-15', 2), '2024-02-15');
  assert.equal(L.ulangTahun('2024-02-29', 1), '2025-02-28');
  assert.equal(L.ulangTahun('2024-02-29', 4), '2028-02-29');
});
test('jatuh tempo: belum 1 tahun = nanti', () => {
  const r = jt('2026-06-01', [], '2026-12-08');
  assert.equal(r.status, 'nanti'); assert.equal(r.ke, 1); assert.equal(r.ultah, '2027-06-01'); assert.equal(r.mulai, '2027-05-02');
});
test('jatuh tempo: masuk 30 hari = ajukan, batas tepat', () => {
  assert.equal(jt('2022-01-07', [], '2026-12-08').status, 'ajukan');       // ultah 2027-01-07, buka 2026-12-08
  assert.equal(jt('2022-01-08', ['2026-01-02'], '2026-12-08').status, 'nanti');  // buka besok, siklus lalu sudah
  assert.equal(jt('2022-01-07', [], '2026-12-08').sisa, 30);
});
test('jatuh tempo: hari ultah sendiri masih siklus itu', () => {
  const r = jt('2022-12-08', [], '2026-12-08');
  assert.equal(r.status, 'ajukan'); assert.equal(r.ke, 4); assert.equal(r.sisa, 0);
});
test('jatuh tempo: dokumen menutup siklus = sudah', () => {
  const r = jt('2022-01-07', ['2026-12-01'], '2026-12-08');
  assert.equal(r.status, 'sudah'); assert.equal(r.dok.tanggal_surat, '2026-12-01');
});
test('jatuh tempo: siklus lalu tanpa dokumen = lewat', () => {
  const r = jt('2022-03-01', [], '2026-11-20');                              // ultah 2026-03-01 terlewat
  assert.equal(r.status, 'lewat'); assert.equal(r.ke, 4); assert.equal(r.ultah, '2026-03-01'); assert.equal(r.sisa, -264);
});
test('jatuh tempo: siklus lalu ada dokumen = nanti, batas 90 hari', () => {
  assert.equal(jt('2022-03-01', ['2026-09-15'], '2026-11-20').status, 'nanti');   // terlambat 198 hari
  assert.equal(jt('2022-03-01', ['2025-12-01'], '2026-11-20').status, 'nanti');   // tepat 90 hari sebelum ultah 2026-03-01
  assert.equal(jt('2022-03-01', ['2025-11-30'], '2026-11-20').status, 'lewat');   // 91 hari sebelum: siklus sebelumnya
});
test('jatuh tempo: dicatat saat lewat menutup tahun yang terlewat', () => {
  const r = jt('2022-03-01', [], '2026-11-20');
  assert.equal(r.status, 'lewat'); assert.equal(r.batas, '2026-11-30');
  assert.equal(jt('2022-03-01', ['2026-11-20'], '2026-11-20').status, 'nanti');   // < 2026-12-01: menutup ke-4
  assert.equal(jt('2022-03-01', [], '2026-12-01').hangus, 4);
});
test('jatuh tempo: terlewat lebih dari jendelanya = hangus, fokus tahun berikutnya', () => {
  const r = jt('2024-02-01', [], '2026-12-08');      // ultah ke-2 2026-02-01, jendela habis 2026-11-02
  assert.equal(r.status, 'nanti'); assert.equal(r.ke, 3); assert.equal(r.hangus, 2);
  assert.equal(jt('2024-02-01', [], '2026-11-02').status, 'lewat');
  assert.equal(jt('2024-02-01', [], '2026-11-03').status, 'nanti');
  assert.equal(jt('2024-02-01', ['2026-01-01'], '2026-12-08').hangus, null);
});
test('jatuh tempo: jendela buka, tahun lalu kosong = ajukan', () => {
  const r = jt('2022-01-07', [], '2026-12-08');
  assert.equal(r.status, 'ajukan'); assert.equal(r.ke, 5); assert.equal(r.hangus, 4);
});
test('jatuh tempo: tahun pertama belum lewat tidak dianggap lewat', () => {
  assert.equal(jt('2026-01-10', [], '2026-12-08').status, 'nanti');
});
test('jatuh tempo: tanpa tgl masuk, staf tidak aktif disaring, jenis lain diabaikan', () => {
  assert.equal(jt(null, [], '2026-12-08').status, 'tanpa');
  assert.equal(jt('2022-01-07', [], '2026-12-08', 'Non Aktif'), undefined);
  const r = L.jatuhTempoTransport([{ no_karyawan: 'A', tgl_join: '2022-01-07', status: 'Aktif' }],
    [{ jenis: 'F-KCPK', no_karyawan: 'A', tanggal_surat: '2026-12-01' }, { jenis: 'F-TPCT', no_karyawan: 'B', tanggal_surat: '2026-12-01' }], '2026-12-08')[0];
  assert.equal(r.status, 'ajukan');
});
test('jatuh tempo: tanggal dokumen cadangan tgl_kirim', () => {
  const r = L.jatuhTempoTransport([{ no_karyawan: 'A', tgl_join: '2022-01-07', status: 'Aktif' }],
    [{ jenis: 'F-TPCT', no_karyawan: 'A', tanggal_surat: null, tgl_kirim: '2026-12-05' }], '2026-12-08')[0];
  assert.equal(r.status, 'sudah');
});

// ---------- hak dokumen ----------
test('hakDokumen: tanpa baris = semua true', () => {
  assert.deepEqual(L.hakDokumen(new Map(), 'A'), { tr_ct: true, ct_5thn: true, sewa: true });
  assert.deepEqual(L.hakDokumen(null, 'A'), { tr_ct: true, ct_5thn: true, sewa: true });
  assert.deepEqual(L.hakDokumen(new Map([['A', { tr_ct: false, ct_5thn: true, sewa: false }]]), 'A'), { tr_ct: false, ct_5thn: true, sewa: false });
});
test('barisHak: semua centang = null (hapus), selain itu baris lengkap', () => {
  assert.equal(L.barisHak('A', { tr_ct: true, ct_5thn: true, sewa: true }), null);
  assert.deepEqual(L.barisHak('A', { tr_ct: false, ct_5thn: true, sewa: true }), { no_karyawan: 'A', tr_ct: false, ct_5thn: true, sewa: true });
});

test('penimpa nomor BPJS/Inhealth: isi di web menimpa; sama dengan Bioku tidak disimpan', () => {
  const b = { ...STAF_B[0], no_bpjs_tk: '11111111111', no_bpjs_kes: null, no_inhealth: null };
  const p = L.penimpaDari(b, { status: 'Aktif', jabatan: 'Staff', departemen: 'HR', atasan_1_nama: 'Budi', tgl_join: '2020-01-06',
    no_bpjs_tk: '11111111111', no_bpjs_kes: ' 0001234567890 ', no_inhealth: '' });
  assert.equal(p.kosong, false);
  assert.deepEqual([p.row.no_bpjs_tk, p.row.no_bpjs_kes, p.row.no_inhealth], [null, '0001234567890', null]);
  const r = L.terapkanStafWeb([b], [p.row])[0];
  assert.deepEqual([r.no_bpjs_tk, r.no_bpjs_kes, r._web], ['11111111111', '0001234567890', ['no_bpjs_kes']]);
});

// ---------- keluarga: Bioku + perubahan web ----------
const KB = [{ id: 7, no_karyawan: 'S1', hubungan: 'Anak', nama: 'Cici', jk: 'Perempuan', tgl_lahir: '2015-01-01', no_bpjs_kes: null, no_inhealth: null },
            { id: 8, no_karyawan: 'S1', hubungan: 'Istri', nama: 'Ina', jk: 'Perempuan', tgl_lahir: '1990-01-01', no_bpjs_kes: '0001', no_inhealth: null },
            { id: 9, no_karyawan: 'S1', hubungan: 'Anak', nama: 'Dodi', jk: 'Laki-laki', tgl_lahir: '2018-01-01', no_bpjs_kes: null, no_inhealth: null }];
test('gabungKeluarga: ubah menimpa, hapus menyembunyikan, baru ditambah, urut istri lalu anak menurut tgl lahir', () => {
  const r = L.gabungKeluarga(KB, [
    { id: 1, no_karyawan: 'S1', bioku_id: 8, hapus: false, hubungan: 'Istri', nama: 'Ina Lestari', jk: 'Perempuan', tgl_lahir: '1990-01-01', no_bpjs_kes: '0002', no_inhealth: '55' },
    { id: 2, no_karyawan: 'S1', bioku_id: 9, hapus: true },
    { id: 3, no_karyawan: 'S1', bioku_id: null, hapus: false, hubungan: 'Anak', nama: 'Bayu', jk: 'Laki-laki', tgl_lahir: '2024-05-01' }]);
  assert.deepEqual(r.map(x => [x.nama, x._sumber]), [['Ina Lestari', 'ubah'], ['Cici', 'bioku'], ['Bayu', 'baru']]);
  assert.equal(r[0].no_inhealth, '55');
  assert.equal(r[0]._asli.nama, 'Ina');
  assert.equal(KB[1].nama, 'Ina', 'data Bioku tidak boleh berubah');
  assert.deepEqual(L.gabungKeluarga(KB, []).map(x => x.id), [8, 7, 9]);
});
test('barisKeluargaWeb: nama wajib; sama dengan Bioku = null; spasi dirapikan', () => {
  assert.ok(L.barisKeluargaWeb('S1', { nama: '  ' }).galat);
  assert.equal(L.barisKeluargaWeb('S1', { ...KB[1] }, KB[1]).row, null);
  const u = L.barisKeluargaWeb('S1', { ...KB[1], nama: ' Ina L ' }, KB[1]).row;
  assert.deepEqual([u.bioku_id, u.nama, u.hapus, u.no_inhealth], [8, 'Ina L', false, null]);
  const b = L.barisKeluargaWeb('S1', { hubungan: 'Anak', nama: 'Bayu', tgl_lahir: '' }).row;
  assert.deepEqual([b.bioku_id, b.tgl_lahir], [null, null]);
});

// ---------- Report Kehadiran ----------
test('laporanKehadiran: H bila tidak cuti, kode bila cuti, minggu ditandai, batal diabaikan, nomor lama ikut kunci', () => {
  const staf = [
    { no_karyawan: 'S1', nama: 'Ani', kunci: 'K1', status: 'Aktif', tgl_join: '2020-01-01', perusahaan: 'BJA' },
    { no_karyawan: 'N1', nama: 'Ani lama', kunci: 'K1', status: 'Non Aktif', tgl_join: '2015-01-01', perusahaan: 'BJA' },
    { no_karyawan: 'S2', nama: 'Budi', kunci: 'K2', status: 'Aktif', tgl_join: '2026-11-10', perusahaan: 'BJA' },
    { no_karyawan: 'S3', nama: 'Cici', kunci: 'K3', status: 'Non Aktif', tgl_join: '2019-01-01', perusahaan: 'BJA' }];
  const web = [{ no_karyawan: 'S1', type_cuti: 'CT', status: 'dicetak', tanggal_cuti: ['2026-11-02', '2026-11-03'] },
               { no_karyawan: 'S1', type_cuti: 'CK', status: 'batal', tanggal_cuti: ['2026-11-04'] }];
  const bioku = [{ no_karyawan: 'N1', kunci: 'K1', kode_tipe: 'P25', status: 'riwayat', mulai: '2026-10-31', sampai: '2026-11-01', tanggal_cuti: [] }];
  const r = L.laporanKehadiran({ staf, web, bioku, bulan: '2026-11', hari: '2026-11-20' });
  assert.equal(r.hari.length, 30);
  assert.equal(r.hari[0].minggu, true);            // 1 Nov 2026 hari Minggu
  assert.deepEqual(r.baris.map(b => b.nama), ['Ani', 'Budi']);   // Cici tidak aktif & tanpa cuti
  const ani = r.baris[0];
  assert.deepEqual(ani.sel.slice(0, 5), ['P25', 'CT', 'CT', 'H', 'H']);
  assert.equal(ani.sel[20], '');                    // 21 Nov sesudah hari ini
  assert.deepEqual(ani.jumlah, { P25: 1, CT: 2, H: 17 });
  const budi = r.baris[1];
  assert.deepEqual([budi.sel[8], budi.sel[9]], ['', 'H']);   // sebelum / sesudah tanggal masuk
  assert.deepEqual(r.kode, ['CT', 'P25']);
  assert.equal('jabatan' in ani, true);
});
test('tanggalAjuan: tanggal_cuti dipakai, cadangan rentang mulai..sampai', () => {
  assert.deepEqual(L.tanggalAjuan({ tanggal_cuti: ['2026-01-05'] }), ['2026-01-05']);
  assert.deepEqual(L.tanggalAjuan({ mulai: '2026-01-30', sampai: '2026-02-01' }), ['2026-01-30', '2026-01-31', '2026-02-01']);
  assert.deepEqual(L.tanggalAjuan({}), []);
});

test('asal rekrut: dasar = kabupaten Bioku; hanya yang beda disimpan di staf_web', () => {
  const b = { no_karyawan: 'S9', nama: 'X', status: 'Aktif', kabupaten: 'Simalungun' };
  assert.equal(L.terapkanStafWeb([b], [])[0].asal_rekrut, 'Simalungun');
  assert.equal(L.penimpaDari(b, { status: 'Aktif', asal_rekrut: 'Simalungun' }).kosong, true);
  const p = L.penimpaDari(b, { status: 'Aktif', asal_rekrut: 'Medan' });
  assert.equal(p.row.asal_rekrut, 'Medan');
  const r = L.terapkanStafWeb([b], [p.row])[0];
  assert.equal(r.asal_rekrut, 'Medan'); assert.deepEqual(r._web, ['asal_rekrut']); assert.equal(r._asli.asal_rekrut, 'Simalungun');
});

test('statusKeluargaPajak: M/S/K/TK ke format form transport', () => {
  assert.equal(L.statusKeluargaPajak('M2'), 'K2'); assert.equal(L.statusKeluargaPajak('S0'), 'TK'); assert.equal(L.statusKeluargaPajak('K/1'), 'K1');
  assert.equal(L.statusKeluargaPajak('tk/2'), 'TK2'); assert.equal(L.statusKeluargaPajak('M4'), 'K3'); assert.equal(L.statusKeluargaPajak(' '), null);
  assert.equal(L.statusKeluargaPajak('Lain'), 'Lain');
});
test('status keluarga: dasar = status pajak Bioku; hanya yang beda disimpan', () => {
  const b = { no_karyawan: 'S8', status: 'Aktif', status_pajak: 'S0' };
  assert.equal(L.terapkanStafWeb([b], [])[0].status_keluarga, 'TK');
  assert.equal(L.penimpaDari(b, { status: 'Aktif', status_keluarga: 'TK' }).kosong, true);
  const r = L.terapkanStafWeb([b], [L.penimpaDari(b, { status: 'Aktif', status_keluarga: 'K3' }).row])[0];
  assert.equal(r.status_keluarga, 'K3'); assert.equal(r._asli.status_keluarga, 'TK');
  assert.equal(L.terapkanStafWeb([{ no_karyawan: 'S7' }], [])[0].status_keluarga, null);
});

test('barisKeluargaWeb: tanda kuliah disimpan; tanpa perubahan lain dari Bioku tetap jadi penimpa', () => {
  const asli = { id: 5, hubungan: 'Anak', nama: 'Bima', jk: null, tgl_lahir: '2003-01-01', no_bpjs_kes: null, no_inhealth: null };
  const isi = { hubungan: 'Anak', nama: 'Bima', tgl_lahir: '2003-01-01' };
  assert.equal(L.barisKeluargaWeb('S1', isi, asli).row, null);
  assert.equal(L.barisKeluargaWeb('S1', { ...isi, kuliah: true }, asli).row.kuliah, true);
  assert.equal(L.barisKeluargaWeb('S1', { ...isi, kuliah: false }, null).row.kuliah, null);
  assert.equal(L.gabungKeluarga([asli], [{ id: 9, bioku_id: 5, ...isi, kuliah: true }])[0].kuliah, true);
});

test('dariWeb: tanda ditambah_pada sama dengan disinkron_pada', () => {
  assert.equal(L.dariWeb({ ditambah_pada: '2026-12-26T02:00:00+00:00', disinkron_pada: '2026-12-26T02:00:00.000Z' }), true);
  assert.equal(L.dariWeb({ ditambah_pada: '2026-12-26T02:00:00Z', disinkron_pada: '2026-12-27T01:00:00Z' }), false); // sudah disinkron Bioku
  assert.equal(L.dariWeb({ ditambah_pada: null, disinkron_pada: '2026-12-27T01:00:00Z' }), false);
});
test('barisStafBaru: isi wajib, nomor kembar, baris bertanda', () => {
  const ada = [{ no_karyawan: 'BJA-1' }], kini = '2026-12-26T02:00:00.000Z';
  const isi = { no_karyawan: ' bja-2 ', nama: 'Budi ', perusahaan: 'BJA', tgl_join: '2026-12-01', nik: '', status: 'Aktif' };
  assert.match(L.barisStafBaru({ ...isi, no_karyawan: '' }, ada, kini).galat, /No karyawan/);
  assert.match(L.barisStafBaru({ ...isi, nama: ' ' }, ada, kini).galat, /Nama/);
  assert.match(L.barisStafBaru({ ...isi, perusahaan: '' }, ada, kini).galat, /PT/);
  assert.match(L.barisStafBaru({ ...isi, tgl_join: '' }, ada, kini).galat, /Tanggal masuk/);
  assert.match(L.barisStafBaru({ ...isi, no_karyawan: 'bja-1' }, ada, kini).galat, /sudah ada/);
  const { row } = L.barisStafBaru(isi, ada, kini);
  assert.equal(row.no_karyawan, 'BJA-2'); assert.equal(row.nama, 'Budi'); assert.equal(row.nik, null);
  assert.equal(row.ditambah_pada, kini); assert.equal(row.disinkron_pada, kini); assert.equal(row.status, 'Aktif');
  assert.equal(L.barisStafBaru({ ...isi, status: 'Non Aktif' }, ada, kini).row.status, 'Non Aktif');
});
test('penimpaDari: tanggal pengangkatan berbeda dari Bioku disimpan, sama = ikut Bioku', () => {
  const b = { no_karyawan: 'S9', tgl_join: '2015-03-01', tgl_diangkat: '2020-01-01' };
  assert.equal(L.penimpaDari(b, { tgl_join: '2015-03-01', tgl_diangkat: '2021-06-01' }).row.tgl_diangkat, '2021-06-01');
  assert.equal(L.penimpaDari(b, { tgl_join: '2015-03-01', tgl_diangkat: '2020-01-01' }).kosong, true);
  assert.equal(L.terapkanStafWeb([b], [{ no_karyawan: 'S9', tgl_diangkat: '2021-06-01' }])[0].tgl_diangkat, '2021-06-01');
});
test('tanggal pengangkatan kosong = tanggal masuk (termasuk tanggal masuk yang diubah di web)', () => {
  const b = { no_karyawan: 'S8', tgl_join: '2015-03-01', tgl_diangkat: null };
  assert.equal(L.terapkanStafWeb([b], [])[0].tgl_diangkat, '2015-03-01');
  assert.equal(L.terapkanStafWeb([b], [{ no_karyawan: 'S8', tgl_join: '2016-01-01' }])[0].tgl_diangkat, '2016-01-01');
  assert.deepEqual(L.terapkanStafWeb([b], [])[0]._web, []);
  assert.equal(L.dasarBioku(b, 'tgl_diangkat'), '2015-03-01');
  // form berisi tanggal masuk (diubah) di kedua kolom: tanggal pengangkatan tidak disimpan
  const p = L.penimpaDari(b, { tgl_join: '2016-01-01', tgl_diangkat: '2016-01-01' });
  assert.equal(p.row.tgl_join, '2016-01-01'); assert.equal(p.row.tgl_diangkat, null);
  assert.equal(L.penimpaDari(b, { tgl_join: '2015-03-01', tgl_diangkat: '2020-05-01' }).row.tgl_diangkat, '2020-05-01');
});
