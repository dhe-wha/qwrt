// Uji form & kartu cuti. Bagian "pembanding" menjalankan kode ASLI Bioku (tests/fixtures/lokal/, hasil
// tests/ambil-bioku.sh, tidak di-commit) dan salinan di web/kartu-cuti.js pada data yang sama:
// hasilnya harus sama persis. Tanpa salinan lokal, bagian pembanding dilewati (bukan lulus diam-diam).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const K = require('../web/kartu-cuti.js');

const HARI_INI = '2026-12-06';
const TIPE = { CT: 'CT - CUTI TAHUNAN', CP: 'CP - CUTI PERJALANAN', CK: 'CK - CUTI KOMPENSASI',
  P21: 'P21 - IZIN KARYAWAN SENDIRI NIKAH', H2: 'H2 - CUTI MELAHIRKAN' };
const CTX = { hariIni: HARI_INI, tipeNama: k => TIPE[k] || null };
// Pembanding Bioku memakai aturan Bioku apa adanya (web punya aturan "blok yang cukup", lihat uji di bawah).
const CTXB = Object.assign({}, CTX, { samaBioku: true });

// ---------- unit ----------
test('tglKartu / tglPanjang / tglIndo', () => {
  assert.equal(K.tglKartu('2026-04-09'), '09 Apr 26');
  assert.equal(K.tglPanjang('2024-03-01'), '01 Maret 2024');
  assert.equal(K.tglPanjang(null), '—');
  assert.equal(K.tglIndo('2026-12-06'), '06 Desember 2026');
});
test('tanggalRentang: inklusif, maksimal 92', () => {
  assert.deepEqual(K.tanggalRentang('2026-12-30', '2027-01-02'), ['2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02']);
  assert.equal(K.tanggalRentang('2026-01-01', '2026-12-31').length, 92);
  assert.deepEqual(K.tanggalRentang('2026-02-02', '2026-02-01'), []);
});
test('rentangTerpakai: tanggal centang paling awal & akhir', () => {
  assert.deepEqual(K.rentangTerpakai(['2026-03-05', '2026-03-02', '2026-03-04']), { mulai: '2026-03-02', sampai: '2026-03-05' });
  assert.equal(K.rentangTerpakai([]), null);
});
test('pakaiSaldo: hanya CT CL CP CK', () => {
  assert.deepEqual(['CT', 'CL', 'CP', 'CK', 'P21', 'H2'].map(K.pakaiSaldo), [true, true, true, true, false, false]);
});
test('saldoForm: staf CT minus ditambah hak periode berjalan', () => {
  const per = [{ tipe_cuti: 'CT', jumlah: 12, awal: '2025-04-01', akhir: '2026-03-31' }];
  assert.equal(K.saldoForm({ saldo: -2, staf: true, tipe: 'CT', periode: per, tgl: '2026-03-20' }), 10);
  assert.equal(K.saldoForm({ saldo: -2, staf: false, tipe: 'CT', periode: per, tgl: '2026-03-20' }), -2);
  assert.equal(K.saldoForm({ saldo: 5, staf: true, tipe: 'CT', periode: per, tgl: '2026-03-20' }), 5);
  assert.equal(K.saldoForm({ saldo: -2, staf: true, tipe: 'CT', periode: per, tgl: '2026-04-20' }), -2);
  assert.equal(K.saldoForm({ saldo: 7, staf: true, tipe: 'P21', periode: per, tgl: '2026-03-20' }), 0);
});
test('cekJatah: tolak baris baru melebihi jatah, ingatkan baris lama yang tidak ditambah', () => {
  assert.equal(K.cekJatah({ jatah: 3, nama: 'P21' }, 3, null), null);
  assert.equal(K.cekJatah({ jatah: 3, nama: 'P21' }, 4, null).tolak, true);
  assert.equal(K.cekJatah({ jatah: 3, nama: 'P21' }, 4, 5).tolak, false);
  assert.equal(K.cekJatah({ jatah: 3, nama: 'P21' }, 6, 5).tolak, true);
  assert.equal(K.cekJatah({ jatah: null, nama: 'CT' }, 40, null), null);
});
test('tipeBoleh: berlaku untuk staf dan jenis kelamin', () => {
  const t = [{ kode: 'CT', berlaku_untuk: 'Semua', aktif: true }, { kode: 'CP', berlaku_untuk: 'Staf', aktif: true },
    { kode: 'NS', berlaku_untuk: 'Non Staf', aktif: true }, { kode: 'H2', berlaku_untuk: 'Semua', khusus_jk: 'Perempuan', aktif: true },
    { kode: 'XX', berlaku_untuk: 'Semua', aktif: false }];
  assert.deepEqual(K.tipeBoleh(t, 'Laki-Laki').map(x => x.kode), ['CT', 'CP']);
  assert.deepEqual(K.tipeBoleh(t, 'Perempuan').map(x => x.kode), ['CT', 'CP', 'H2']);
});
test('rakitForm: nilai diamankan, watermark DRAFT hanya untuk draft', () => {
  const n = K.formNilai({ e: { status: 'draft', keterangan: '<b>x</b>', type_cuti: 'CT', tanggal_cuti: [] },
    k: { nama: 'ani staf', perusahaan: 'BJA', level_karyawan: 'Staf' }, ptNama: 'Biomasa Jaya Abadi', ttd: {}, riwayat: [] });
  const h = K.rakitForm(n);
  assert.match(h, /draft-wm">DRAFT/);
  assert.match(h, /&lt;b&gt;x&lt;\/b&gt;/);
  assert.match(h, /PT BIOMASA JAYA ABADI/);
  assert.match(h, /Ani Staf/);
  assert.doesNotMatch(K.rakitForm(K.formNilai({ e: { status: 'dicetak', tanggal_cuti: [] }, k: {}, ptNama: '', ttd: {}, riwayat: [] })), /draft-wm">DRAFT/);
});
test('formNilai: pengajuan sebelumnya = mulai terakhir sebelum pengajuan ini, kosong bila tidak ada', () => {
  const rw = [{ id: 'b1', mulai: '2026-01-05', sampai: '2026-01-06', jumlah_hari: 2 },
    { id: 'w9', mulai: '2026-05-01', sampai: '2026-05-01', jumlah_hari: 1 }, { id: 'w7', mulai: '2026-03-01', sampai: '2026-03-03', jumlah_hari: 3 }];
  const n = K.formNilai({ e: { id: 'w9', mulai: '2026-05-01', tanggal_cuti: ['2026-05-01'] }, k: {}, ptNama: '', ttd: {}, riwayat: rw });
  assert.equal(n['Mulai Cuti Sebelumnya'], '01 Maret 2026');
  assert.equal(n['Jumlah Pengambilan Sebelumnya'], 3);
  const n2 = K.formNilai({ e: { mulai: '2025-01-01', tanggal_cuti: [] }, k: {}, ptNama: '', ttd: {}, riwayat: rw });
  assert.equal(n2['Mulai Cuti Sebelumnya'], '');
  assert.equal(n2['Jumlah Pengambilan Sebelumnya'], '');
});

// ---------- pembanding dengan kode asli Bioku ----------
const LOKAL = path.join(__dirname, 'fixtures', 'lokal');
const ADA = fs.existsSync(path.join(LOKAL, 'bioku_kartu_asli.js'));
const lewati = ADA ? false : 'salinan Bioku tidak ada: jalankan bash tests/ambil-bioku.sh di WSL';

function muatAsli() {
  const kode = fs.readFileSync(path.join(LOKAL, 'bioku_kartu_asli.js'), 'utf8');
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const ctx = vm.createContext({
    esc, hariIniLokal: () => HARI_INI, tipeCutiInfo: k => (TIPE[k] ? { kode: k, nama: TIPE[k] } : null),
    COMPANIES: { BJA: 'PT Biomasa Jaya Abadi', BTL: 'PT Banyan Tumbuh Lestari' },
    masterBagian: { B1: 'Bagian Satu' }, masterDep: { HRD: 'Human Resource' },
    profile: { nama: 'Pembuat Uji', role_id: 'hrga' }, ROLES: [{ id: 'hrga', name: 'HR-GA' }],
    render() {}, toast() {}, sb: null, muatMaster: async () => {}, state: {}, console,
  });
  return vm.runInContext(kode + '\n;({ kartuBlok, kartuSusun, kartuHtml, kk, KARTU_DIPERIKSA })', ctx);
}

function acak(seed) {
  let s = seed;
  const r = () => (s = (s * 1103515245 + 12345) % 2147483648) / 2147483648;
  const tgl = (a, n) => { const d = new Date(a + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
  const staf = r() < 0.7;
  const k = { no_karyawan: 'X' + seed, nik: r() < 0.8 ? 'N' + seed : null, nama: 'Orang ' + seed, jabatan: 'Staff', perusahaan: r() < 0.5 ? 'BJA' : 'BTL',
    bagian: r() < 0.5 ? 'B1' : null, departemen: 'HRD', tgl_join: tgl('2019-01-01', Math.floor(r() * 900)),
    tgl_diangkat: r() < 0.5 ? tgl('2020-01-01', Math.floor(r() * 400)) : null, level_karyawan: staf ? 'Staf' : 'Non Staf' };
  const periode = [];
  const mulai = tgl('2020-01-01', Math.floor(r() * 700));
  const nper = Math.floor(r() * 6);
  for (let i = 0; i < nper; i++) {
    const awal = K.tambahTahun(mulai, i), akhir = tgl(K.tambahTahun(mulai, i + 1), -1);
    periode.push({ no_karyawan: k.no_karyawan, tipe_cuti: r() < 0.9 ? 'CT' : (r() < 0.5 ? 'CL' : null), periode: i + 1, jumlah: 12,
      awal, akhir, tgl_hangus: r() < 0.85 ? K.tambahTahun(akhir, 2) : null, catatan: null });
  }
  const ajuan = [];
  const n = Math.floor(r() * 40);
  for (let i = 0; i < n; i++) {
    const m = r() < 0.05 ? null : tgl('2020-03-01', Math.floor(r() * 2400));
    const hari = 1 + Math.floor(r() * 9);
    const tipe = ['CT', 'CT', 'CT', 'CT', 'CP', 'CK', 'P21', 'H2'][Math.floor(r() * 8)];
    const p = periode[Math.floor(r() * Math.max(1, periode.length))];
    const lbl = r() < 0.15 && p ? 'cuti ' + p.awal.slice(2, 4) + '/' + String(Number(p.awal.slice(2, 4)) + 1).padStart(2, '0') : (r() < 0.2 ? 'urusan <keluarga> & "x"' : null);
    ajuan.push({ id: i + 1, no_karyawan: k.no_karyawan, type_cuti: tipe, mulai: m, sampai: m ? tgl(m, hari - 1) : null, jumlah_hari: hari,
      keterangan: lbl, status: r() < 0.08 ? 'batal' : 'riwayat', tgl_matang: null, tgl_pengajuan: m ? tgl(m, Math.floor(r() * 40) - 30) : null });
  }
  if (periode.length && r() < 0.3) {
    ajuan.push({ id: 999, no_karyawan: k.no_karyawan, type_cuti: 'CT', mulai: null, sampai: null, jumlah_hari: 3, keterangan: null,
      status: 'hangus', tgl_matang: periode[0].akhir, tgl_pengajuan: null });
  }
  const lama = staf && r() < 0.3 ? { nik: 'L' + seed, masuk: tgl('2018-01-01', Math.floor(r() * 300)) } : null;
  return { k, periode, ajuan, lama, utuh: r() < 0.85 };
}

// Kasus batas buatan: tanggal tepat sama di setiap perbandingan (data acak hampir tidak pernah kena).
function batas() {
  const k = { no_karyawan: 'B1', nik: 'NB1', nama: 'Batas', jabatan: 'S', perusahaan: 'BJA', bagian: null, departemen: 'HRD',
    tgl_join: '2023-01-01', tgl_diangkat: null, level_karyawan: 'Staf' };
  const periode = [
    { tipe_cuti: 'CT', periode: 1, jumlah: 12, awal: '2024-01-01', akhir: '2024-12-31', tgl_hangus: '2025-06-30' },
    { tipe_cuti: 'CT', periode: 2, jumlah: 12, awal: '2025-01-01', akhir: '2025-12-31', tgl_hangus: '2027-12-31' }];
  return [
    // cuti tepat di hari hangus periode 1 (hangus >= tglCek)
    { k, periode, ajuan: [{ id: 1, type_cuti: 'CT', mulai: '2025-06-30', sampai: '2025-06-30', jumlah_hari: 1, tgl_pengajuan: '2025-06-30', status: 'riwayat' }] },
    // tgl pengajuan tepat di hari hangus, mulai sesudahnya
    { k, periode, ajuan: [{ id: 1, type_cuti: 'CT', mulai: '2025-07-10', sampai: '2025-07-10', jumlah_hari: 1, tgl_pengajuan: '2025-06-30', status: 'riwayat' }] },
    // cuti tepat di hari periode matang (akhir <= mulai)
    { k, periode, ajuan: [{ id: 1, type_cuti: 'CT', mulai: '2024-12-31', sampai: '2024-12-31', jumlah_hari: 2, tgl_pengajuan: '2024-12-31', status: 'riwayat' }] },
    // blok berikutnya mulai tepat hari ini
    { k: Object.assign({}, k, { level_karyawan: 'Non Staf', tgl_diangkat: '2025-12-06' }), periode: [],
      ajuan: [{ id: 1, type_cuti: 'CT', mulai: '2026-01-05', sampai: '2026-01-06', jumlah_hari: 2, status: 'riwayat' }] },
    // dua periode sama-sama sah, cuti tepat di hari hangus P1: asli memilih P1 (paling tua), bukan P2
    { k, periode: [{ tipe_cuti: 'CT', periode: 1, jumlah: 12, awal: '2023-01-01', akhir: '2023-12-31', tgl_hangus: '2025-06-30' },
                   { tipe_cuti: 'CT', periode: 2, jumlah: 12, awal: '2024-01-01', akhir: '2024-12-31', tgl_hangus: '2026-12-31' }],
      ajuan: [{ id: 1, type_cuti: 'CT', mulai: '2025-06-30', sampai: '2025-06-30', jumlah_hari: 1, tgl_pengajuan: '2025-06-30', status: 'riwayat' }] },
    // P1 sudah hangus tapi bersisa, cuti tepat di hari P2 matang: asli memilih P2, bukan jatuh ke P1
    { k, periode: [{ tipe_cuti: 'CT', periode: 1, jumlah: 12, awal: '2023-01-01', akhir: '2023-12-31', tgl_hangus: '2024-06-30' },
                   { tipe_cuti: 'CT', periode: 2, jumlah: 12, awal: '2024-01-01', akhir: '2024-12-31', tgl_hangus: '2026-12-31' }],
      ajuan: [{ id: 1, type_cuti: 'CT', mulai: '2024-12-31', sampai: '2024-12-31', jumlah_hari: 1, tgl_pengajuan: '2024-12-31', status: 'riwayat' }] },
    // hangus tepat sebelum hari ini → tulisan "Hangus N hari"
    { k, periode: [{ tipe_cuti: 'CT', periode: 1, jumlah: 12, awal: '2023-01-01', akhir: '2023-12-31', tgl_hangus: '2026-12-05' },
                   { tipe_cuti: 'CT', periode: 2, jumlah: 12, awal: '2024-01-01', akhir: '2024-12-31', tgl_hangus: '2026-12-06' }], ajuan: [] },
  ];
}

test('kartuSusun staf: CT masuk blok matang tertua yang sisanya cukup, sisa blok lama dibawa', () => {
  const k = { level_karyawan: 'Staf', tgl_join: '2022-01-15' };
  const periode = [{ tipe_cuti: 'CT', awal: '2024-01-15', akhir: '2025-01-14', jumlah: 7, tgl_hangus: '2027-01-14' },
                   { tipe_cuti: 'CT', awal: '2025-01-15', akhir: '2026-01-14', jumlah: 12, tgl_hangus: '2028-01-14' }];
  const ajuan = [{ id: 1, type_cuti: 'CT', mulai: '2025-05-23', sampai: '2025-05-26', jumlah_hari: 4 },
                 { id: 2, type_cuti: 'CT', mulai: '2026-05-29', sampai: '2026-06-11', jumlah_hari: 12 },
                 { id: 3, type_cuti: 'CP', mulai: '2026-06-12', sampai: '2026-06-17', jumlah_hari: 4 }];
  const r = K.kartuSusun(k, periode, ajuan, CTX);
  const isi = t => t.isi.filter(x => x.mulai).map(x => x.mulai + ':' + x.sisa);
  assert.deepEqual(isi(r.isiBlok[0]), ['2025-05-23:3']);
  assert.deepEqual(isi(r.isiBlok[1]), ['2026-05-29:3', '2026-06-12:3']);
  assert.equal(r.isiBlok[1].bawaan, 0);
  assert.equal(r.isiBlok[1].bawaPlus, 3);
  assert.equal(r.isiBlok[0].sisa, 0);
  assert.equal(r.isiBlok[0].isi[9].sisa, 0);   // baris kosong blok lama: sisanya sudah pindah
  assert.ok(K.kartuHtml({ kry: k, periode, ajuan }, CTX).includes('<div class="pjk">bawa 3 hari'));
  // tak ada blok yang cukup: tetap blok tertua, utangnya dibawa
  const r2 = K.kartuSusun(k, periode, [{ id: 9, type_cuti: 'CT', mulai: '2026-05-29', sampai: '2026-06-20', jumlah_hari: 15 }], CTX);
  assert.equal(r2.isiBlok[0].isi[0].sisa, -8);
  assert.equal(r2.isiBlok[1].bawaan, -8);
});

test('pembanding kartuSusun: kasus batas sama persis dengan Bioku', { skip: lewati }, () => {
  const A = muatAsli();
  batas().forEach((d, i) => {
    assert.deepEqual(JSON.parse(JSON.stringify(K.kartuSusun(d.k, d.periode, d.ajuan, CTXB))),
      JSON.parse(JSON.stringify(A.kartuSusun(d.k, d.periode, d.ajuan))), 'beda di kasus batas ' + (i + 1));
  });
});

test('pembanding kartuSusun: 400 kartu acak sama persis dengan Bioku', { skip: lewati }, () => {
  const A = muatAsli();
  let isi = 0, minus = 0, hangus = 0;
  for (let seed = 1; seed <= 400; seed++) {
    const d = acak(seed);
    const asli = JSON.parse(JSON.stringify(A.kartuSusun(d.k, d.periode, d.ajuan)));
    const web = JSON.parse(JSON.stringify(K.kartuSusun(d.k, d.periode, d.ajuan, CTXB)));
    assert.deepEqual(web, asli, 'beda di seed ' + seed);
    asli.isiBlok.forEach(t => { if (t.isi.some(x => x.mulai)) isi++; if (t.sisa < 0) minus++; if (t.isi.some(x => /Hangus|hangus/.test(x.ket || ''))) hangus++; });
  }
  assert.ok(isi > 300 && minus > 50 && hangus > 20, `cakupan kurang: berisi ${isi}, minus ${minus}, hangus ${hangus}`);
});

test('pembanding kartuHtml: 200 kartu acak, HTML sama persis dengan Bioku', { skip: lewati }, () => {
  const A = muatAsli();
  for (let seed = 1; seed <= 200; seed++) {
    const d = acak(seed);
    Object.assign(A.kk, { kry: d.k, periode: d.periode, ajuan: d.ajuan, lama: d.lama, utuh: d.utuh, no: d.k.no_karyawan });
    const asli = A.kartuHtml();
    const web = K.kartuHtml({ kry: d.k, periode: d.periode, ajuan: d.ajuan, lama: d.lama, utuh: d.utuh, no: d.k.no_karyawan,
      ptNama: { BJA: 'PT Biomasa Jaya Abadi', BTL: 'PT Banyan Tumbuh Lestari' }[d.k.perusahaan],
      bagian: d.k.bagian ? 'Bagian Satu' : 'Human Resource',
      dibuat: { nama: 'Pembuat Uji', jabatan: 'HR-GA' }, diperiksa: A.KARTU_DIPERIKSA }, CTXB);
    assert.equal(web, asli, 'beda di seed ' + seed);
  }
});

test('pembanding TPL_CUTI: template form sama dengan Bioku (tanpa komentar HTML)', { skip: lewati }, () => {
  const t = fs.readFileSync(path.join(LOKAL, 'bioku_tpl_cuti.js'), 'utf8');
  const asli = vm.runInNewContext(t.replace(/^\/\/.*\n/, '') + '\n;TPL_CUTI');
  assert.equal(K.TPL_CUTI, asli.replace(/\n[ \t]*<!--[\s\S]*?-->/g, ''));   // buang komentar + barisnya saja
});
