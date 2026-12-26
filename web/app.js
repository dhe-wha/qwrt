'use strict';
// =================== ikon (garis 24x24, dari tema) ===================
const P = {
  leaf:'<path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10Z"/><path d="M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12"/>',
  search:'<circle cx="11" cy="11" r="7.5"/><path d="m20.5 20.5-4.2-4.2"/>',
  users:'<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>',
  file:'<path d="M14 2.5H6.5a2 2 0 0 0-2 2v15a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2V8z"/><path d="M14 2.5V8h5.5M15.5 13h-7M15.5 17h-7"/>',
  left:'<path d="m15 18-6-6 6-6"/>',
  plus:'<path d="M12 5v14M5 12h14"/>',
  refresh:'<path d="M21 4v6h-6"/><path d="M20.5 15a9 9 0 1 1-2.1-9.4L21 10"/>',
  clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  grid:'<rect x="3" y="4" width="18" height="17" rx="2"/><path d="M3 9h18M9 9v12M15 9v12M3 15h18M8 2.5v3M16 2.5v3"/>',
  download:'<path d="M12 3v12M7 10l5 5 5-5M4 20h16"/>',
  calendar:'<rect x="3" y="4.5" width="18" height="17" rx="2.5"/><path d="M16 2.5v4M8 2.5v4M3 10h18"/>',
  power:'<path d="M18.4 6.6a9 9 0 1 1-12.8 0M12 2v10"/>',
  check:'<path d="M5 12.5 10 17 19 7"/>',
  filter:'<path d="M22 3H2l8 9.46V19l4 2v-8.54z"/>',
  printer:'<path d="M6 9V2.5h12V9M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="7.5" rx="1"/>',
  gear:'<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
};
const ic = (n, cls = 'i') => `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true">${P[n]}</svg>`;
const $ = s => document.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const L = window.CutiLogika;

// =================== koneksi ===================
const CFG = window.CUTI_CONFIG || {};
let sb = null;

function layar(html) {
  $('#layarIsi').innerHTML = html;
  $('#layar').classList.remove('hide');
  $('#app').classList.add('hide');
}

function layarLogin(pesan) {
  layar(`<h2>Masuk</h2><p>Pengajuan cuti staf</p>
    <form id="fLogin">
      <div class="fld2"><label for="lEmail">Email</label><input id="lEmail" type="email" autocomplete="username" required></div>
      <div class="fld2"><label for="lPass">Password</label><input id="lPass" type="password" autocomplete="current-password" required></div>
      <div class="pesan bad" id="lPesan">${esc(pesan || '')}</div>
      <button class="pbtn" id="lBtn" type="submit">Masuk</button>
    </form>`);
  $('#fLogin').addEventListener('submit', async e => {
    e.preventDefault();
    $('#lBtn').disabled = true; $('#lPesan').textContent = '';
    const { error } = await sb.auth.signInWithPassword({ email: $('#lEmail').value.trim(), password: $('#lPass').value });
    $('#lBtn').disabled = false;
    if (error) $('#lPesan').textContent = error.message === 'Invalid login credentials' ? 'Email atau password salah.' : error.message;
    else mulai();
  });
}

async function mulai() {
  if (!window.supabase) return layar('<h2>Tidak bisa memuat</h2><p>Pustaka Supabase gagal dimuat. Periksa koneksi internet lalu muat ulang halaman.</p>');
  if (!CFG.SUPABASE_URL || !CFG.SUPABASE_ANON) {
    return layar('<h2>Belum dikonfigurasi</h2><p>Isi <code>SUPABASE_ANON</code> di <code>web/config.js</code> dengan kunci <b>anon public</b> dari Supabase Dashboard → Project Settings → API Keys.</p>');
  }
  if (!sb) sb = window.supabase.createClient(CFG.SUPABASE_URL, CFG.SUPABASE_ANON, { db: { schema: 'cuti_staf' } });

  const { data: { session } } = await sb.auth.getSession();
  if (!session) return layarLogin();

  const { data: boleh, error } = await sb.rpc('boleh');
  if (error) return layar(`<h2>Gagal memeriksa akses</h2><p>${esc(error.message)}</p><p style="margin-top:8px">Pastikan skema <code>cuti_staf</code> sudah ditambahkan di Settings → Data API → Exposed schemas.</p><button class="pbtn" id="kl">Keluar</button>`), $('#kl').onclick = keluar;
  if (!boleh) return layar(`<h2>Akun tidak diizinkan</h2><p>Akun <b>${esc(session.user.email)}</b> tidak terdaftar untuk aplikasi cuti ini.</p><button class="pbtn" id="kl">Keluar</button>`), $('#kl').onclick = keluar;

  const email = session.user.email || '';
  $('#namaAkun').textContent = email;
  $('#ava').textContent = $('#av2').textContent = (email[0] || '?').toUpperCase();
  $('#layar').classList.add('hide');
  $('#app').classList.remove('hide');
  bangunShell();
  await muatData();
}

async function keluar() { if (sb) await sb.auth.signOut(); location.reload(); }

// =================== data ===================
const K = window.KartuCuti;
const T = window.SuratTransport;
const DATA = { dokumen: [], staf: [], stafBioku: [], stafMap: new Map(), saldo: new Map(), cuti: [], riwayat: [], periodeBioku: [], periodeWeb: [],
  tipe: [], tipeMap: new Map(), hak: new Map(), keluarga: new Map(), kelHapus: new Map(), pt: new Map(), ttd: new Map(), ttdJabatan: new Map(), atur: {}, saya: null };

async function muatData() {
  // semua lewat halaman + urutan tetap: satu permintaan bisa terpotong diam-diam di 1000 baris
  const ambil = (tabel, kolom, urut) => L.ambilSemua((a, b) => {
    let q = sb.from(tabel).select(kolom);
    urut.forEach(([c, naik]) => { q = q.order(c, { ascending: naik !== false }); });
    return q.range(a, b);
  });
  const h = await Promise.all([
    ambil('staf', '*', [['nama'], ['no_karyawan']]),
    ambil('v_saldo_cuti', 'no_karyawan,hak,terpakai,sisa,awal_berlaku,sisa_bioku,disinkron_pada', [['no_karyawan']]),
    ambil('pengajuan_cuti', '*', [['mulai', false], ['id', false]]),
    ambil('riwayat_bioku', '*', [['id']]),
    ambil('periode_bioku', '*', [['awal'], ['id']]),
    ambil('periode_web', '*', [['awal'], ['id']]),
    ambil('tipe_cuti', '*', [['kode']]),
    ambil('perusahaan', '*', [['kode']]),
    ambil('penandatangan', '*', [['perusahaan'], ['level']]),
    ambil('pengaturan', '*', [['kunci']]),
  ]);
  const err = h.find(x => x.error);
  if (err) { toast2('Gagal memuat data: ' + err.error.message); return; }
  const [rs, rv, rc, rr, rpb, rpw, rt, rpt, rtt, ra] = h.map(x => x.data);
  // penimpa data staf dari web (boleh gagal sebelum migrasi 007): status, jabatan, dst. yang diubah di web
  const { data: sw } = await sb.from('staf_web').select('*');
  // Monitoring Dokumen (boleh gagal sebelum migrasi 008)
  const dk = await L.ambilSemua((a, b) => sb.from('dokumen_staf').select('*').order('id').range(a, b));
  DATA.dokumen = dk.error ? [] : dk.data;
  // centang hak dokumen per staf (boleh gagal sebelum migrasi 009: semua dianggap dicentang)
  const { data: hd } = await sb.from('hak_dokumen').select('*');
  DATA.hak = new Map((hd || []).map(r => [r.no_karyawan, r]));
  // keluarga staf dari Bioku (boleh gagal sebelum migrasi 010)
  const { data: kl } = await sb.from('keluarga_bioku').select('*').order('no_karyawan').order('urutan').order('id');
  // perubahan keluarga dari web (boleh gagal sebelum migrasi 012)
  const { data: kw } = await sb.from('keluarga_web').select('*').order('id');
  const kelompok = rows => { const m = new Map(); (rows || []).forEach(r => { if (!m.has(r.no_karyawan)) m.set(r.no_karyawan, []); m.get(r.no_karyawan).push(r); }); return m; };
  const kb = kelompok(kl), kwm = kelompok(kw);
  DATA.keluarga = new Map([...new Set([...kb.keys(), ...kwm.keys()])].map(no => [no, L.gabungKeluarga(kb.get(no), kwm.get(no))]));
  // anggota Bioku yang dihapus di web (hanya yang masih ada di Bioku), untuk tombol "tampilkan lagi"
  const idBioku = new Set((kl || []).map(r => Number(r.id)));
  DATA.kelHapus = kelompok((kw || []).filter(w => w.hapus && idBioku.has(Number(w.bioku_id))));
  DATA.stafBioku = rs;
  DATA.staf = L.terapkanStafWeb(rs, sw || []); DATA.stafMap = new Map(DATA.staf.map(s => [s.no_karyawan, s]));
  DATA.saldo = new Map(rv.map(r => [r.no_karyawan, r]));
  DATA.cuti = rc; DATA.riwayat = rr; DATA.periodeBioku = rpb; DATA.periodeWeb = rpw;
  DATA.tipe = rt; DATA.tipeMap = new Map(rt.map(t => [t.kode, t]));
  DATA.pt = new Map(rpt.map(p => [p.kode, p.nama]));
  DATA.ttd = new Map(rtt.map(t => [t.perusahaan + '|' + t.level, t.nama]));
  DATA.ttdJabatan = new Map(rtt.map(t => [t.perusahaan + '|' + t.level, t.jabatan || '']));
  // nama & peran pengguna yang login menurut Bioku (baris sendiri saja; boleh gagal sebelum migrasi 006)
  const { data: sy } = await sb.from('pengguna').select('*').limit(1);
  DATA.saya = (sy && sy[0]) || null;
  DATA.atur = Object.fromEntries(ra.map(r => [r.kunci, r.nilai || '']));
  const akhir = DATA.staf.reduce((a, s) => (!L.dariWeb(s) && s.disinkron_pada > a ? s.disinkron_pada : a), '');
  $('#nStaf').textContent = `${DATA.staf.filter(s => s.status === 'Aktif').length} staf aktif`;
  $('#tglSinkron').textContent = akhir ? 'sinkron ' + L.formatTanggal(akhir) : 'belum pernah sinkron';
  render();
}

const tipeNama = k => DATA.tipeMap.get(k)?.nama || null;
const KCTX = () => ({ hariIni: hariIni(), tipeNama });
const kunciDari = s => (s && s.kunci) || 'KRY:' + (s && s.no_karyawan);
const urutMulai = (a, b) => (a.mulai ? (b.mulai ? a.mulai.localeCompare(b.mulai) : -1) : (b.mulai ? 1 : 0));

/* Data kartu cuti satu staf: periode Bioku + periode web, dan seluruh pengajuan (riwayat Bioku dari
   semua nomor milik orang yang sama + pengajuan web), persis seperti yang dimuat kartu di Bioku. */
function kartuData(no) {
  const s = DATA.stafMap.get(no);
  if (!s) return null;
  const kunci = kunciDari(s);
  const nomor = new Set(DATA.staf.filter(x => kunciDari(x) === kunci).map(x => x.no_karyawan));
  const periode = [
    ...DATA.periodeBioku.filter(p => p.kunci === kunci),
    ...DATA.periodeWeb.filter(p => p.kunci === kunci).map(p => ({ ...p, web: true })),
  ].sort((a, b) => (a.awal || '').localeCompare(b.awal || ''));
  const ajuan = [
    ...DATA.riwayat.filter(r => r.kunci === kunci).map(r => ({ id: 'b' + r.id, no_karyawan: r.no_karyawan, type_cuti: r.kode_tipe,
      mulai: r.mulai, sampai: r.sampai, jumlah_hari: r.jumlah_hari, keterangan: r.keterangan, status: r.status,
      tgl_matang: r.tgl_matang, tgl_pengajuan: r.tgl_pengajuan })),
    ...DATA.cuti.filter(c => nomor.has(c.no_karyawan)).map(c => ({ id: 'w' + c.id, no_karyawan: c.no_karyawan, type_cuti: c.type_cuti,
      mulai: c.mulai, sampai: c.sampai, jumlah_hari: c.jumlah_hari, keterangan: c.keterangan, status: c.status,
      tgl_matang: null, tgl_pengajuan: c.tgl_pengajuan })),
  ].sort(urutMulai);
  const pt = DATA.pt.get(s.perusahaan);
  return {
    kry: { ...s, level_karyawan: 'Staf' }, periode, ajuan,
    lama: s.nik_kartu ? { nik: s.nik_kartu, masuk: s.masuk_kartu } : null,
    utuh: s.utuh !== false, no: s.no_karyawan,
    ptNama: pt ? 'PT ' + pt : s.perusahaan, bagian: s.bagian_nama || s.departemen || '',
    ...kakiKartu(s.perusahaan),
  };
}
/* Kaki kartu, seperti Bioku: "Dibuat" = pengguna yang login (nama & peran dari app_user Bioku),
   "Diperiksa" = approver HR-GA PT staf (nama & jabatan dari Bioku). Isian di Setting menimpa bila diisi. */
function kakiKartu(pt) {
  const a = DATA.atur, kunciTtd = pt + '|HR-GA';
  return {
    dibuat: { nama: a.kartu_dibuat_nama || DATA.saya?.nama || '', jabatan: a.kartu_dibuat_jabatan || DATA.saya?.jabatan || '' },
    diperiksa: { nama: a.kartu_diperiksa_nama || DATA.ttd.get(kunciTtd) || '', jabatan: a.kartu_diperiksa_jabatan || DATA.ttdJabatan.get(kunciTtd) || '' },
  };
}
// Pengajuan lain NOMOR yang sama (bukan seluruh kunci), belum batal — untuk "Pengajuan Cuti Sebelumnya".
function riwayatSebelum(no) {
  return [
    ...DATA.riwayat.filter(r => r.no_karyawan === no && r.status !== 'batal' && r.mulai)
      .map(r => ({ id: 'b' + r.id, mulai: r.mulai, sampai: r.sampai, jumlah_hari: r.jumlah_hari })),
    ...DATA.cuti.filter(c => c.no_karyawan === no && c.status !== 'batal' && c.mulai)
      .map(c => ({ id: 'w' + c.id, mulai: c.mulai, sampai: c.sampai, jumlah_hari: c.jumlah_hari })),
  ];
}
/* HTML form + kartu untuk satu pengajuan. e: { id ('w12'/'b3'/null), no_karyawan, ... } */
function dokumenCuti(e) {
  const s = DATA.stafMap.get(e.no_karyawan) || {};
  const kd = kartuData(e.no_karyawan);
  if (kd && e.lokal) {   // pengajuan yang sedang diisi ikut tergambar di kartu (belum tentu tersimpan)
    kd.ajuan = kd.ajuan.filter(a => a.id !== e.id).concat([{ id: e.id || 'baru', no_karyawan: e.no_karyawan,
      type_cuti: e.type_cuti, mulai: e.mulai, sampai: e.sampai, jumlah_hari: e.jumlah_hari, keterangan: e.keterangan,
      status: e.status, tgl_matang: null, tgl_pengajuan: e.tgl_pengajuan }]).sort(urutMulai);
  }
  const nilai = K.formNilai({ e, k: s, ptNama: DATA.pt.get(s.perusahaan) || '',
    ttd: { 'HR-GA': DATA.ttd.get(s.perusahaan + '|HR-GA') || '', 'Direktur': DATA.ttd.get(s.perusahaan + '|Direktur') || '' },
    riwayat: riwayatSebelum(e.no_karyawan), lama: kd && kd.lama });
  return K.formDenganKartu(nilai, kd, e.mulai, KCTX());
}

// =================== kerangka (sidebar tema) ===================
const MENU = [
  { k: 'pengajuan', l: 'Pengajuan Cuti', i: 'plus' },
  { k: 'daftar', l: 'Daftar Pengajuan', i: 'file' },
  { k: 'staf', l: 'Data Staf', i: 'users' },
  { k: 'dokumen', l: 'Monitoring Dokumen', i: 'calendar' },
  { k: 'transport', l: 'Jatuh Tempo Transport', i: 'clock' },
  { k: 'kehadiran', l: 'Report Kehadiran', i: 'grid' },
  { k: 'setting', l: 'Setting', i: 'gear' },
];
let active = localStorage.getItem('cs.active');
if (!MENU.some(m => m.k === active)) active = 'pengajuan';
let shellSiap = false;
const side = $('#sb'), ind = $('#ind'), menu = $('#menu');
const btn = k => menu.querySelector(`[data-k="${k}"]`);
const shut = () => side.classList.contains('shut');

function bangunShell() {
  if (shellSiap) return; shellSiap = true;
  $('#logo').innerHTML = $('#logo2').innerHTML = ic('leaf');
  $('#close').innerHTML = ic('left');
  $('#sIcon').innerHTML = ic('search');
  $('#crown').innerHTML = ic('users');
  $('#keluar').innerHTML = $('#keluar2').innerHTML = ic('power');
  $('#railMain').innerHTML = ic('plus');
  $('#tuneBtn').innerHTML = ic('refresh');
  menu.innerHTML = MENU.map(m => `<button class="item" data-k="${m.k}" data-tip="${m.l}">${ic(m.i)}<span class="fade">${m.l}</span></button>`).join('');
  $('#dock').innerHTML = MENU.map(m => `<button class="t" data-dock="${m.k}">${m.l}</button>`).join('');
  $('#acts').innerHTML = `<button aria-label="Muat ulang" title="Muat ulang" data-act="muat">${ic('refresh')}</button>`;
  if (localStorage.getItem('cs.shut') === '1' || innerWidth < 720) side.classList.add('shut');

  menu.addEventListener('click', e => { const b = e.target.closest('.item'); if (b) pilih(b.dataset.k); });
  $('#dock').addEventListener('click', e => { const b = e.target.closest('[data-dock]'); if (b) pilih(b.dataset.dock); });
  $('#logo').addEventListener('click', () => toggleShut());
  $('#close').addEventListener('click', () => toggleShut(true));
  $('#search').addEventListener('click', () => { if (shut()) { toggleShut(false); setTimeout(() => $('#q').focus(), 350); } });
  $('#q').addEventListener('input', e => {
    const q = e.target.value.trim().toLowerCase();
    MENU.forEach(m => { btn(m.k).style.display = !q || m.l.toLowerCase().includes(q) ? '' : 'none'; });
    place();
  });
  $('#keluar').addEventListener('click', keluar);
  $('#keluar2').addEventListener('click', keluar);
  $('#railMain').addEventListener('click', () => { formBaru(); pilih('pengajuan'); });
  [$('#muatUlang'), $('#tuneBtn')].forEach(b => b.addEventListener('click', () => muatData().then(() => toast2('Data dimuat ulang.'))));
  $('#acts').addEventListener('click', e => { if (e.target.closest('[data-act="muat"]')) muatData().then(() => toast2('Data dimuat ulang.')); });
  addEventListener('keydown', e => {
    if (e.key === 'Escape' && !$('#modal').classList.contains('hide')) { tutupModal(); return; }
    if (!(e.ctrlKey || e.metaKey)) return;
    const k = e.key.toLowerCase();
    if (k === 'k') { e.preventDefault(); if (shut()) toggleShut(false); setTimeout(() => $('#q').focus(), 350); }
    if (k === 'b') { e.preventDefault(); toggleShut(); }
  });
  new ResizeObserver(place).observe(menu);
  side.addEventListener('transitionend', e => { if (e.target.classList.contains('nav')) place(); });
  addEventListener('resize', place);

  const tip = $('#tip');
  side.addEventListener('mouseover', e => {
    const t = e.target.closest('[data-tip]');
    if (!t || !shut()) return tip.classList.remove('show');
    const r = t.getBoundingClientRect(), sr = side.getBoundingClientRect();
    tip.innerHTML = esc(t.dataset.tip) + (t.dataset.kbd ? `<kbd>${t.dataset.kbd}</kbd>` : '');
    tip.style.left = (sr.right + 12) + 'px'; tip.style.top = (r.top + r.height / 2 - 15) + 'px';
    tip.classList.add('show');
  });
  side.addEventListener('mouseleave', () => tip.classList.remove('show'));

  $('#mTutup').addEventListener('click', tutupModal);
  $('#modal').addEventListener('click', e => { if (e.target.id === 'modal') tutupModal(); });
  $('#mAksi').addEventListener('click', async e => {
    const b = e.target.closest('[data-m]'); if (!b) return;
    if (b.dataset.m === 'print') return printForm();
    if (b.dataset.m === 'cetak') return cetakLihat();
    if (await simpanForm()) $('#mFrame').srcdoc = dokumenCuti(formKeE(UI.form));
  });

  pilih(active, true);
  requestAnimationFrame(() => { place(); requestAnimationFrame(() => side.classList.remove('boot')); });
  document.fonts && document.fonts.ready.then(place);
}

function place() {
  const el = btn(active);
  if (!el || el.style.display === 'none') { ind.style.opacity = 0; return; }
  ind.style.opacity = 1;
  ind.style.transform = `translateY(${el.offsetTop}px)`;
  ind.style.height = el.offsetHeight + 'px';
  ind.style.left = el.offsetLeft + 'px';
}

function toggleShut(force) {
  const v = force === undefined ? !shut() : force;
  side.classList.toggle('shut', v);
  localStorage.setItem('cs.shut', v ? '1' : '0');
  $('#tip').classList.remove('show');
}

function pilih(k, first) {
  active = k; localStorage.setItem('cs.active', k);
  const m = MENU.find(x => x.k === k);
  menu.querySelectorAll('.item').forEach(b => b.classList.toggle('on', b.dataset.k === k));
  $('#dock').querySelectorAll('.t').forEach(b => b.classList.toggle('on', b.dataset.dock === k));
  $('#vlabel').textContent = m.l;
  $('#pgTitle').textContent = m.l;
  place();
  render(first);
}

// =================== popup form & kartu ===================
/* opsi: { judul, html, bisaUbah, cetak } — bisaUbah menampilkan Simpan & Print (pengajuan yang sedang diisi);
   cetak = { html, sesudah } menampilkan Print saja (cetak ulang dari Daftar Pengajuan). */
let MODAL_CETAK = null;
function bukaModal({ judul, html, bisaUbah, cetak }) {
  $('#mJudul').textContent = judul;
  MODAL_CETAK = cetak || null;
  $('#mAksi').innerHTML = bisaUbah
    ? `<button class="mbtn" data-m="simpan">${ic('check')} Simpan</button><button class="mbtn ya" data-m="print">${ic('printer')} Print</button>`
    : cetak ? `<button class="mbtn ya" data-m="cetak">${ic('printer')} Print</button>` : '';
  $('#mFrame').srcdoc = html;
  $('#modal').classList.remove('hide');
}
function tutupModal() { $('#modal').classList.add('hide'); $('#mFrame').srcdoc = ''; }

// =================== halaman ===================
const hariIni = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const formKosong = () => ({ id: null, no: '', cari: '', tgl_pengajuan: hariIni(), type_cuti: 'CT', mulai: '', sampai: '', tanggal: [],
  keterangan: '', delegasi: '', no_telp: '', catatan_hrd: '', status: 'draft', saldo_awal: 0, sisa_saldo: 0, asli_hari: null });
const UI = {  // keadaan isian yang bertahan saat data dimuat ulang
  form: formKosong(),
  daftar: { cari: '', tahun: String(new Date().getFullYear()), status: 'aktif', sumber: '', hal: 1 },
  staf: { cari: '', status: 'Aktif', edit: null, detail: null, kel: null, baru: false },  // kel: 'baru' | 'b:<id Bioku>' | 'w:<id web>'
  setting: { no: '' },
  dokumen: { jenis: 'F-TPCT', cari: '', tahun: '', status: '', edit: null },
  transport: { cari: '', status: 'perlu' },
  kehadiran: { bulan: hariIni().slice(0, 7), pt: '', cari: '' },
};
function formBaru() { UI.form = formKosong(); }

let shownKey = null;
// Semua tabel: tinggi dibatasi 8 baris (header ikut, sticky) supaya scrollbar geser kiri-kanan langsung terlihat.
const BARIS_TAMPIL = 8;
function batasBaris() {
  if (document.documentElement.classList.contains('hp')) return;   // versi HP: tabel jadi kartu
  document.querySelectorAll('#pages .tblwrap, #pages .kh-wrap').forEach(w => {
    const t = w.querySelector('table'), rows = t && t.tBodies[0] ? t.tBodies[0].rows : [];
    // tabel berhalaman (data-per-hal) sudah pendek: tampil utuh, tanpa batas 8 baris
    if (rows.length <= BARIS_TAMPIL || w.hasAttribute('data-per-hal')) { w.style.maxHeight = ''; return; }
    let h = t.tHead ? t.tHead.offsetHeight : 0;
    for (let i = 0; i < BARIS_TAMPIL; i++) h += rows[i].offsetHeight;
    w.style.maxHeight = (h + (w.offsetHeight - w.clientHeight)) + 'px';   // + scrollbar bawah & garis tepi
  });
}
let batasJadwal = 0;
const jadwalBatas = () => { cancelAnimationFrame(batasJadwal); batasJadwal = requestAnimationFrame(batasBaris); };
new MutationObserver(jadwalBatas).observe(document.getElementById('pages') || document.body, { childList: true, subtree: true });
window.addEventListener('resize', jadwalBatas);

function render(first) {
  const pagesEl = $('#pages');
  const baru = shownKey !== active;
  shownKey = active;
  pagesEl.querySelectorAll('.page').forEach(old => { if (baru) { old.classList.add('out'); setTimeout(() => old.remove(), 300); } else old.remove(); });
  const pg = document.createElement('div');
  pg.className = 'page' + (baru && !first ? ' in' : '');
  pagesEl.appendChild(pg);
  ({ pengajuan: halPengajuan, daftar: halDaftar, staf: halStaf, dokumen: halDokumen, transport: halTransport, kehadiran: halKehadiran, setting: halSetting })[active](pg);
}

// ---------- Pengajuan Cuti ----------
let saldoToken = 0;
async function hitungSaldo() {
  const f = UI.form, s = DATA.stafMap.get(f.no), token = ++saldoToken;
  if (!s || !K.pakaiSaldo(f.type_cuti)) { f.saldo_awal = 0; f.sisa_saldo = 0; return; }
  const tgl = f.mulai || f.tgl_pengajuan || hariIni();     // saldo PADA tanggal mulai cutinya, bukan hari ini
  const { data, error } = await sb.rpc('saldo_pada', { p_no_karyawan: f.no, p_tanggal: tgl, p_abaikan: f.id || null, p_tipe: f.type_cuti });
  if (token !== saldoToken) return;                         // jawaban lama, sudah ada pertanyaan yang lebih baru
  if (error) { toast2('Saldo tidak bisa dihitung: ' + error.message); return; }
  const mentah = data && data[0] ? Number(data[0].saldo) : 0;
  f.saldo_awal = K.saldoForm({ saldo: mentah, staf: true, tipe: f.type_cuti, periode: (kartuData(f.no) || {}).periode, tgl });
  f.sisa_saldo = f.saldo_awal - f.tanggal.length;
}
function formKeE(f, status) {
  const r = K.rentangTerpakai(f.tanggal) || {};
  return { id: f.id ? 'w' + f.id : null, no_karyawan: f.no, tgl_pengajuan: f.tgl_pengajuan, type_cuti: f.type_cuti,
    mulai: r.mulai || null, sampai: r.sampai || null, jumlah_hari: f.tanggal.length, tanggal_cuti: f.tanggal,
    keterangan: f.keterangan, delegasi: f.delegasi, no_telp: f.no_telp, catatan_hrd: f.catatan_hrd,
    saldo_awal: f.saldo_awal, sisa_saldo: f.sisa_saldo, status: status || f.status, lokal: true };
}
function masalahForm(f) {
  if (!DATA.stafMap.get(f.no)) return 'Pilih staf dari daftar.';
  if (!DATA.tipeMap.get(f.type_cuti)) return 'Pilih tipe cuti.';
  if (!f.tanggal.length) return 'Centang minimal satu tanggal cuti.';
  const j = K.cekJatah(jatahTipe(f.type_cuti), f.tanggal.length, f.asli_hari);
  if (j && j.tolak) return j.pesan;
  return null;
}
const jatahTipe = k => { const t = DATA.tipeMap.get(k); return t ? { jatah: t.jatah_hari, nama: t.nama } : null; };

async function simpanForm(statusBaru, diam) {
  const f = UI.form;
  const m = masalahForm(f);
  if (m) { toast2('Belum bisa disimpan: ' + m); return false; }
  const e = formKeE(f, statusBaru);
  const row = { no_karyawan: f.no, tgl_pengajuan: f.tgl_pengajuan || hariIni(), type_cuti: f.type_cuti,
    mulai: e.mulai, sampai: e.sampai, jumlah_hari: f.tanggal.length, tanggal_cuti: f.tanggal.slice().sort(),
    keterangan: f.keterangan.trim() || null, delegasi: f.delegasi.trim() || null, no_telp: f.no_telp.trim() || null,
    catatan_hrd: f.catatan_hrd.trim() || null, saldo_awal: f.saldo_awal, sisa_saldo: f.sisa_saldo,
    status: e.status, diubah_pada: new Date().toISOString() };
  const q = f.id ? sb.from('pengajuan_cuti').update(row).eq('id', f.id) : sb.from('pengajuan_cuti').insert(row);
  const { data, error } = await q.select('id').single();
  if (error) { toast2('Belum bisa disimpan: ' + error.message); return false; }
  f.id = data.id; f.status = row.status; f.asli_hari = row.jumlah_hari;
  if (!diam) toast2('Pengajuan cuti tersimpan.');
  await muatData();
  return true;
}
/* Print: jendela cetak dibuka LANGSUNG dari klik, tanpa await sebelumnya (peramban menolak membuka
   kotak cetak kalau jedanya jauh dari klik). Status naik ke 'dicetak' di kertasnya, lalu disimpan SESUDAH mencetak. */
function printForm() {
  const f = UI.form;
  const m = masalahForm(f);
  if (m) { toast2('Belum bisa dicetak: ' + m); return; }
  const status = f.status === 'draft' ? 'dicetak' : f.status;
  if (!bukaCetak(dokumenCuti(formKeE(f, status)))) return;
  simpanForm(status, true).then(ok => { if (ok) toast2('Tercetak dan tersimpan (status: dicetak).'); });
}
function bukaCetak(html) {           // dipanggil langsung dari klik, tanpa await sebelumnya
  const w = window.open('', '_blank');
  if (!w) { toast2('Peramban memblokir jendela cetak. Izinkan pop-up untuk situs ini, lalu tekan Print lagi.'); return false; }
  w.document.open(); w.document.write(html); w.document.close();
  // kop surat berlogo: tunggu gambarnya siap, kalau tidak logo bisa hilang dari kertas
  const belum = [...w.document.images].filter(i => !i.complete);
  const cetak = () => { w.focus(); w.print(); };
  if (!belum.length) cetak();
  else Promise.all(belum.map(i => new Promise(ok => { i.onload = i.onerror = ok; }))).then(cetak);
  return true;
}
/* Print dari popup Lihat (Daftar Pengajuan): cetak ulang apa adanya. Pengajuan web yang masih draft naik ke 'dicetak'. */
function cetakLihat() {
  const c = MODAL_CETAK; if (!c) return;
  if (bukaCetak(c.html) && c.sesudah) c.sesudah();
}
function lihatForm() {
  const f = UI.form;
  if (!DATA.stafMap.get(f.no)) { toast2('Pilih staf dulu.'); return; }
  const s = DATA.stafMap.get(f.no);
  bukaModal({ judul: 'Form & Kartu Cuti — ' + s.nama, html: dokumenCuti(formKeE(f)), bisaUbah: true });
}
function bukaEdit(id) {
  const c = DATA.cuti.find(x => x.id === id);
  if (!c) return;
  const tgl = Array.isArray(c.tanggal_cuti) && c.tanggal_cuti.length ? c.tanggal_cuti.slice() : K.tanggalRentang(c.mulai, c.sampai);
  UI.form = { id: c.id, no: c.no_karyawan, cari: DATA.stafMap.get(c.no_karyawan)?.nama || c.no_karyawan,
    tgl_pengajuan: c.tgl_pengajuan || hariIni(), type_cuti: c.type_cuti, mulai: c.mulai || '', sampai: c.sampai || '', tanggal: tgl,
    keterangan: c.keterangan || '', delegasi: c.delegasi || '', no_telp: c.no_telp || '', catatan_hrd: c.catatan_hrd || '',
    status: c.status, saldo_awal: c.saldo_awal || 0, sisa_saldo: c.sisa_saldo || 0, asli_hari: c.jumlah_hari };
  pilih('pengajuan');
  // seperti Bioku: saldo dihitung ulang waktu pengajuan dibuka (pengajuan ini sendiri diabaikan)
  hitungSaldo().then(() => { if (active === 'pengajuan') render(); });
}

const HARI_PENDEK = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
function halPengajuan(pg) {
  const f = UI.form;
  const s = DATA.stafMap.get(f.no);
  const tipeList = K.tipeBoleh(DATA.tipe, s?.jk);
  if (f.type_cuti && !tipeList.some(t => t.kode === f.type_cuti) && DATA.tipeMap.get(f.type_cuti)) tipeList.push(DATA.tipeMap.get(f.type_cuti));
  const judul = f.id ? `Edit pengajuan #${f.id}` : 'Pengajuan baru';
  pg.innerHTML = `<div class="g">
    <div class="c s7"><div class="hrow"><div><h3>Form Pengajuan Cuti</h3><div class="dsub">${esc(judul)} · status <b>${esc(f.status)}</b></div></div>
        <button class="mbtn" id="fBaru" type="button">${ic('plus')} Baru</button></div>
      <form id="fCuti" class="frm" autocomplete="off">
        <div class="fld2 full pick"><label for="fStaf">Staf</label>
          <input id="fStaf" placeholder="Ketik nama, no karyawan, atau NIK..." value="${esc(f.cari)}" ${f.id ? 'disabled' : ''}>
          <div class="daftar hide" id="fStafList"></div></div>
        <div class="fld2"><label for="fTglAju">Tanggal pengajuan</label><input id="fTglAju" type="date" value="${esc(f.tgl_pengajuan)}"></div>
        <div class="fld2"><label for="fTipe">Tipe cuti</label><select id="fTipe">${tipeList.map(t =>
          `<option value="${esc(t.kode)}"${t.kode === f.type_cuti ? ' selected' : ''}>${esc(t.nama)}</option>`).join('')}</select></div>
        <div class="fld2"><label for="fMulai">Mulai</label><input id="fMulai" type="date" value="${esc(f.mulai)}"></div>
        <div class="fld2"><label for="fSampai">Sampai</label><input id="fSampai" type="date" value="${esc(f.sampai)}"></div>
        <div class="fld2 full"><label>Tanggal cuti (centang hari yang diambil)</label><div id="fTanggal"></div></div>
        <div class="fld2"><label for="fTelp">No telp selama cuti</label><input id="fTelp" value="${esc(f.no_telp)}"></div>
        <div class="fld2"><label for="fDelegasi">Delegasi tugas kepada</label><input id="fDelegasi" value="${esc(f.delegasi)}"></div>
        <div class="fld2 full"><label for="fKet">Keterangan</label><textarea id="fKet">${esc(f.keterangan)}</textarea></div>
        <div class="fld2 full"><label for="fHrd">Catatan HRD</label><input id="fHrd" value="${esc(f.catatan_hrd)}"></div>
        <div class="full"><div class="pesan" id="fPesan"></div>
          <div class="tombol3">
            <button class="pbtn" id="fSimpan" type="button">${ic('check')}Simpan</button>
            <button class="pbtn sek" id="fLihat" type="button">${ic('file')}Lihat Form &amp; Kartu</button>
            <button class="pbtn sek" id="fPrint" type="button">${ic('printer')}Print</button>
          </div></div>
      </form></div>
    <div class="c s5" id="infoStaf"></div>
  </div>`;

  // ----- pilih staf -----
  const cari = pg.querySelector('#fStaf'), list = pg.querySelector('#fStafList');
  const tampilDaftar = () => {
    const hasil = L.saringStaf(DATA.staf.filter(x => x.status === 'Aktif'), cari.value).slice(0, 50);
    list.innerHTML = hasil.length
      ? hasil.map(x => `<button type="button" data-no="${esc(x.no_karyawan)}">${esc(x.nama)}<small>${esc(x.no_karyawan)}${x.nik ? ' · ' + esc(x.nik) : ''}</small></button>`).join('')
      : '<div class="kosong">Tidak ada staf aktif yang cocok</div>';
    list.classList.remove('hide');
  };
  cari.addEventListener('focus', tampilDaftar);
  cari.addEventListener('input', () => { f.cari = cari.value; f.no = ''; tampilDaftar(); perbarui(); });
  cari.addEventListener('blur', () => setTimeout(() => list.classList.add('hide'), 150));
  list.addEventListener('mousedown', e => {
    const b = e.target.closest('[data-no]'); if (!b) return;
    const x = DATA.stafMap.get(b.dataset.no);
    f.no = x.no_karyawan; f.cari = x.nama;
    hitungSaldo().then(() => render());
  });

  // ----- isian -----
  const peta = { fTglAju: 'tgl_pengajuan', fTelp: 'no_telp', fDelegasi: 'delegasi', fKet: 'keterangan', fHrd: 'catatan_hrd' };
  Object.entries(peta).forEach(([id, k]) => pg.querySelector('#' + id).addEventListener('input', e => { f[k] = e.target.value; }));
  pg.querySelector('#fTglAju').addEventListener('change', () => { if (!f.mulai) hitungSaldo().then(perbarui); });
  pg.querySelector('#fTipe').addEventListener('change', e => { f.type_cuti = e.target.value; hitungSaldo().then(perbarui); perbarui(); });
  const ubahRentang = () => {
    const rentang = K.tanggalRentang(f.mulai, f.sampai);
    const lama = new Set(f.tanggal);
    // pilihan yang sudah dibuat dipertahankan selama masih di dalam rentang; baris baru: semua dicentang
    f.tanggal = rentang.filter(t => !lama.size || lama.has(t));
    if (!f.tanggal.length) f.tanggal = rentang.slice();
    gambarTanggal(); hitungSaldo().then(perbarui); perbarui();
  };
  pg.querySelector('#fMulai').addEventListener('change', e => { f.mulai = e.target.value; ubahRentang(); });
  pg.querySelector('#fSampai').addEventListener('change', e => { f.sampai = e.target.value; ubahRentang(); });

  function gambarTanggal() {
    const el = pg.querySelector('#fTanggal');
    const rentang = K.tanggalRentang(f.mulai, f.sampai);
    if (!rentang.length) { el.innerHTML = '<div class="kosong kecil">Isi tanggal mulai dan sampai; tiap tanggal di antaranya muncul di sini untuk dicentang.</div>'; return; }
    const pilihan = new Set(f.tanggal);
    el.innerHTML = `<div class="tbar"><button type="button" class="mbtn" data-t="semua">Centang semua</button>
        <button type="button" class="mbtn" data-t="kosong">Kosongkan</button>
        <span class="dsub">${pilihan.size} hari dicentang dari ${rentang.length} tanggal${rentang.length >= 92 ? ' · rentang dipotong 92 hari' : ''}</span></div>
      <div class="tgrid">${rentang.map(t => {
        const d = new Date(t + 'T00:00:00');
        return `<label class="tg2${pilihan.has(t) ? ' on' : ''}${d.getDay() === 0 ? ' mg' : ''}"><input type="checkbox" data-tgl="${t}"${pilihan.has(t) ? ' checked' : ''}>
          <small>${HARI_PENDEK[d.getDay()]}</small><b>${d.getDate()}</b><small>${L.formatTanggal(t).slice(3, 6)}</small></label>`;
      }).join('')}</div>`;
  }
  pg.querySelector('#fTanggal').addEventListener('click', e => {
    const b = e.target.closest('[data-t]');
    if (b) { f.tanggal = b.dataset.t === 'semua' ? K.tanggalRentang(f.mulai, f.sampai) : []; }
    else {
      const c = e.target.closest('input[data-tgl]'); if (!c) return;
      const t = c.dataset.tgl;
      f.tanggal = c.checked ? f.tanggal.concat([t]) : f.tanggal.filter(x => x !== t);
    }
    f.sisa_saldo = K.pakaiSaldo(f.type_cuti) ? f.saldo_awal - f.tanggal.length : 0;
    gambarTanggal(); perbarui();
  });

  function perbarui() {
    const x = DATA.stafMap.get(f.no);
    const m = masalahForm(f);
    const j = K.cekJatah(jatahTipe(f.type_cuti), f.tanggal.length, f.asli_hari);
    const pinjam = K.pakaiSaldo(f.type_cuti) && f.sisa_saldo < 0
      ? `Sisa minus ${f.sisa_saldo}: cuti dipinjam di muka — terpotong sendiri begitu periode berikutnya matang.` : '';
    pg.querySelector('#fPesan').textContent = m || (j && j.pesan) || pinjam;
    pg.querySelector('#fPesan').classList.toggle('bad', !!m);
    ['#fSimpan', '#fPrint'].forEach(id => { pg.querySelector(id).disabled = !!m; });
    pg.querySelector('#fLihat').disabled = !x;
    const sd = x ? DATA.saldo.get(x.no_karyawan) : null;
    pg.querySelector('#infoStaf').innerHTML = x ? `
      <h3>${esc(x.nama)}</h3><div class="dsub">${esc(x.no_karyawan)}${x.nik ? ' · NIK ' + esc(x.nik) : ''}</div>
      <div class="saldo"><div><small>SALDO ${f.mulai ? 'PADA MULAI' : 'SAAT INI'}</small><b>${K.pakaiSaldo(f.type_cuti) ? f.saldo_awal : '-'}</b></div>
        <div><small>DIAMBIL</small><b>${f.tanggal.length}</b></div>
        <div class="sisa${f.sisa_saldo < 0 ? ' minus' : ''}"><small>SISA</small><b>${K.pakaiSaldo(f.type_cuti) ? f.sisa_saldo : '-'}</b></div></div>
      ${K.pakaiSaldo(f.type_cuti) ? '' : `<div class="dsub">${esc(tipeNama(f.type_cuti) || f.type_cuti)} tidak memotong saldo cuti.</div>`}
      <div style="margin-top:10px">
        <div class="kv"><span>Sisa CT hari ini</span><b>${sd ? sd.sisa : 0}${sd && sd.sisa_bioku != null && sd.sisa_bioku !== sd.sisa ? ` <small class="m">(Bioku ${sd.sisa_bioku})</small>` : ''}</b></div>
        <div class="kv"><span>Perusahaan</span><b>${esc(DATA.pt.get(x.perusahaan) || x.perusahaan || '-')}</b></div>
        <div class="kv"><span>Departemen</span><b>${esc(x.departemen || '-')}</b></div>
        <div class="kv"><span>Jabatan</span><b>${esc(x.jabatan || '-')}</b></div>
        <div class="kv"><span>Atasan 1 / 2</span><b>${esc(K.proper(x.atasan_1_nama || '-'))} / ${esc(K.proper(x.atasan_2_nama || '-'))}</b></div>
        <div class="kv"><span>Tanggal masuk</span><b>${L.formatTanggal(x.tgl_join)}</b></div>
      </div>`
      : '<h3>Staf</h3><div class="kosong">Pilih staf untuk melihat saldo cuti.</div>';
  }
  gambarTanggal(); perbarui();

  pg.querySelector('#fBaru').addEventListener('click', () => { formBaru(); render(); });
  pg.querySelector('#fSimpan').addEventListener('click', () => simpanForm());
  pg.querySelector('#fPrint').addEventListener('click', printForm);
  pg.querySelector('#fLihat').addEventListener('click', lihatForm);
}

// ---------- Daftar Pengajuan ----------
function lihatBaris(sumber, id) {
  let e, s;
  if (sumber === 'web') {
    const c = DATA.cuti.find(x => x.id === id); if (!c) return;
    e = { ...c, id: 'w' + c.id, tanggal_cuti: c.tanggal_cuti || [] };
    s = DATA.stafMap.get(c.no_karyawan);
  } else {
    const r = DATA.riwayat.find(x => x.id === id); if (!r) return;
    // riwayat bisa milik nomor lama (Non Staf); kartunya milik staf dengan kunci yang sama
    s = DATA.staf.find(x => x.no_karyawan === r.no_karyawan) || DATA.staf.find(x => kunciDari(x) === r.kunci);
    e = { id: 'b' + r.id, no_karyawan: s ? s.no_karyawan : r.no_karyawan, tgl_pengajuan: r.tgl_pengajuan, type_cuti: r.kode_tipe,
      mulai: r.mulai, sampai: r.sampai, jumlah_hari: r.jumlah_hari, tanggal_cuti: r.tanggal_cuti || [], keterangan: r.keterangan,
      delegasi: r.delegasi, no_telp: '', catatan_hrd: '', saldo_awal: r.saldo_awal, sisa_saldo: r.sisa_saldo, status: r.status };
  }
  if (!s) { toast2('Data staf untuk pengajuan ini tidak ditemukan.'); return; }
  const draft = sumber === 'web' && e.status === 'draft';
  const cetak = { html: dokumenCuti(draft ? { ...e, status: 'dicetak' } : e) };
  if (draft) cetak.sesudah = async () => {
    const { error } = await sb.from('pengajuan_cuti').update({ status: 'dicetak', diubah_pada: new Date().toISOString() }).eq('id', id).eq('status', 'draft');
    if (error) { toast2('Tercetak, tapi status gagal disimpan: ' + error.message); return; }
    toast2('Tercetak (status: dicetak).'); await muatData();
  };
  bukaModal({ judul: `Form & Kartu Cuti — ${s.nama} (${sumber === 'web' ? 'Web' : 'Bioku'})`, html: dokumenCuti(e), bisaUbah: false, cetak });
}

function halDaftar(pg) {
  const u = UI.daftar;
  const semua = L.gabungPengajuan(DATA.cuti, DATA.riwayat, DATA.stafMap, tipeNama);
  const tahunAda = [...new Set([new Date().getFullYear(),
    ...semua.map(r => +String(r.tgl_pengajuan || r.mulai || '').slice(0, 4)).filter(Boolean)])].sort((a, b) => b - a);
  const chips = (id, pilihan, nilai) => `<div class="chips" id="${id}">${pilihan.map(([v, l]) =>
    `<button data-v="${v}" class="${nilai === v ? 'on' : ''}">${l}</button>`).join('')}</div>`;
  pg.innerHTML = `<div class="g"><div class="c wide">
    <div class="alat">
      <label class="csearch">${ic('search')}<input id="dCari" placeholder="Cari nama, no karyawan, NIK..." value="${esc(u.cari)}"></label>
      <select id="dTahun" aria-label="Tahun"><option value="">Semua tahun</option>${tahunAda.map(t => `<option${String(t) === u.tahun ? ' selected' : ''}>${t}</option>`).join('')}</select>
      ${chips('dSumber', [['', 'Semua sumber'], ['web', 'Web'], ['bioku', 'Bioku']], u.sumber)}
      ${chips('dStatus', [['aktif', 'Belum batal'], ['batal', 'Batal'], ['', 'Semua']], u.status)}
    </div>
    <div class="tblwrap" id="dTabel" data-per-hal></div><div class="pager" id="dHal"></div></div></div>`;

  // tabel dibagi per halaman, PER_HAL baris tiap halaman
  const PER_HAL = 8;
  const isi = () => {
    const cocok = L.saringDaftar(semua, u);
    const jmlHal = Math.max(1, Math.ceil(cocok.length / PER_HAL));
    u.hal = Math.min(Math.max(1, u.hal || 1), jmlHal);
    const dari = (u.hal - 1) * PER_HAL, rows = cocok.slice(dari, dari + PER_HAL);
    pg.querySelector('#dHal').innerHTML = cocok.length > PER_HAL ? `<span class="dsub">${dari + 1}–${dari + rows.length} dari ${cocok.length}</span>
      <button class="mbtn" data-hal="-1"${u.hal === 1 ? ' disabled' : ''}>‹ Sebelumnya</button>
      <span class="dsub">Halaman ${u.hal} / ${jmlHal}</span>
      <button class="mbtn" data-hal="1"${u.hal === jmlHal ? ' disabled' : ''}>Berikutnya ›</button>` : '';
    pg.querySelector('#dTabel').innerHTML = rows.length ? `<table class="t"><thead><tr>
        <th>DIAJUKAN</th><th>STAF</th><th>TIPE</th><th>MULAI</th><th>SAMPAI</th><th class="r">HARI</th><th>KETERANGAN</th><th>SUMBER</th><th>STATUS</th><th></th></tr></thead><tbody>
      ${rows.map(c => `<tr data-id="${c.id}" data-sumber="${c.sumber}">
        <td>${L.formatTanggal(c.tgl_pengajuan)}</td>
        <td><b>${esc(c.nama)}</b><div class="dsub">${esc(c.no_karyawan)}</div></td>
        <td class="wrap">${esc(c.tipe)}</td><td>${L.formatTanggal(c.mulai)}</td><td>${L.formatTanggal(c.sampai)}</td>
        <td class="r">${c.jumlah_hari ?? '-'}</td>
        <td class="wrap m ket">${esc(c.keterangan || '')}${c.delegasi ? `<div class="dsub">Delegasi: ${esc(c.delegasi)}</div>` : ''}</td>
        <td><span class="st ${c.sumber === 'web' ? 'info' : 'mut'}">${c.sumber === 'web' ? 'Web' : 'Bioku'}</span></td>
        <td><span class="st ${c.batal ? 'mut' : 'ok'}">${esc(c.statusLabel)}</span></td>
        <td class="aksi"><button class="mbtn" data-lihat>Lihat</button>${c.bisaEdit ? ' <button class="mbtn" data-edit>Edit</button>' : ''}${c.bisaBatal ? ' <button class="mbtn bad" data-batal>Batalkan</button>' : ''}</td></tr>`).join('')}
      </tbody></table>` : '<div class="kosong">Belum ada pengajuan yang cocok dengan saringan.</div>';
  };
  isi();

  pg.querySelector('#dCari').addEventListener('input', e => { u.cari = e.target.value; u.hal = 1; isi(); });
  pg.querySelector('#dTahun').addEventListener('change', e => { u.tahun = e.target.value; u.hal = 1; isi(); });
  pg.querySelector('#dHal').addEventListener('click', e => {
    const b = e.target.closest('[data-hal]'); if (!b || b.disabled) return;
    u.hal += Number(b.dataset.hal); isi();
  });
  [['#dSumber', 'sumber'], ['#dStatus', 'status']].forEach(([sel, k]) => pg.querySelector(sel).addEventListener('click', e => {
    const b = e.target.closest('[data-v]'); if (!b) return;
    u[k] = b.dataset.v; u.hal = 1;
    pg.querySelectorAll(sel + ' button').forEach(x => x.classList.toggle('on', x === b));
    isi();
  }));
  // tombol per baris; pembatalan dengan konfirmasi di baris itu sendiri (tanpa dialog peramban)
  pg.querySelector('#dTabel').addEventListener('click', async e => {
    const tr = e.target.closest('tr[data-id]'); if (!tr) return;
    const id = Number(tr.dataset.id), sumber = tr.dataset.sumber, td = tr.querySelector('td.aksi');
    if (e.target.closest('[data-lihat]')) return lihatBaris(sumber, id);
    if (e.target.closest('[data-edit]')) return bukaEdit(id);
    if (e.target.closest('[data-batal]')) {
      td.dataset.asli = td.innerHTML;
      td.innerHTML = '<button class="mbtn ya" data-ya>Ya, batalkan</button> <button class="mbtn" data-tidak>Tidak</button>';
    } else if (e.target.closest('[data-tidak]')) {
      td.innerHTML = td.dataset.asli;
    } else if (e.target.closest('[data-ya]')) {
      td.innerHTML = '…';
      const { error } = await sb.from('pengajuan_cuti').update({ status: 'batal', diubah_pada: new Date().toISOString() }).eq('id', id);
      if (error) { toast2('Gagal membatalkan: ' + error.message); td.innerHTML = td.dataset.asli; return; }
      toast2('Pengajuan dibatalkan; saldo dikembalikan.');
      await muatData();
    }
  });
}

// ---------- Data Staf ----------
const LABEL_KOLOM = { status: 'Status', jabatan: 'Jabatan', departemen: 'Departemen', atasan_1_nama: 'Atasan 1',
  atasan_2_nama: 'Atasan 2', tgl_join: 'Tanggal masuk', tgl_diangkat: 'Tanggal pengangkatan',
  no_bpjs_tk: 'No BPJS Ketenagakerjaan', no_bpjs_kes: 'No BPJS Kesehatan', no_inhealth: 'No Mandiri Inhealth', asal_rekrut: 'Asal rekrut', status_keluarga: 'Status keluarga' };
function panelEditStaf(no) {
  const s = DATA.stafMap.get(no), b = DATA.stafBioku.find(x => x.no_karyawan === no);
  if (!s || !b) return '';
  const tampil = (k, v) => k === 'tgl_join' || k === 'tgl_diangkat' ? L.formatTanggal(v) : (v || '-');
  const asal = k => `<small class="m">Bioku: ${esc(tampil(k, L.dasarBioku(b, k)))}${s._web.includes(k) ? ' · <b class="webtag">diubah di web</b>' : ''}</small>`;
  const deps = [...new Set(DATA.stafBioku.map(x => x.departemen).filter(Boolean))].sort();
  const nama = [...new Set(DATA.stafBioku.map(x => x.nama).filter(Boolean))].sort();
  return `<div class="c wide" id="panelEdit"><div class="hrow"><div><h3>Ubah data staf — ${esc(s.nama)}</h3>
      <div class="dsub">${esc(s.no_karyawan)}${s.nik ? ' · NIK ' + esc(s.nik) : ''}. Perubahan disimpan di web dan tidak ditimpa sinkron; ${L.dariWeb(s) ? 'nama, NIK, dan PT staf yang ditambah di web tidak bisa diubah di sini' : 'nama, NIK, dan PT tetap mengikuti Bioku'}.</div></div></div>
    <form id="eForm" class="frm" autocomplete="off">
      <div class="fld2"><label for="eStatus">Status ${asal('status')}</label><select id="eStatus">${['Aktif', 'Non Aktif'].map(v =>
        `<option${(s.status === v || (v === 'Non Aktif' && s.status !== 'Aktif')) ? ' selected' : ''}>${v}</option>`).join('')}</select></div>
      <div class="fld2"><label for="eTgl">Tanggal masuk ${asal('tgl_join')}</label><input id="eTgl" type="date" value="${esc(s.tgl_join || '')}"></div>
      <div class="fld2"><label for="eAngkat">Tanggal pengangkatan ${asal('tgl_diangkat')}</label><input id="eAngkat" type="date" value="${esc(s.tgl_diangkat || '')}"></div>
      <div class="fld2"><label for="eJab">Jabatan ${asal('jabatan')}</label><input id="eJab" value="${esc(s.jabatan || '')}"></div>
      <div class="fld2"><label for="eDep">Departemen ${asal('departemen')}</label><input id="eDep" list="lDep" value="${esc(s.departemen || '')}"></div>
      <div class="fld2"><label for="eAt1">Atasan 1 ${asal('atasan_1_nama')}</label><input id="eAt1" list="lNama" value="${esc(s.atasan_1_nama || '')}"></div>
      <div class="fld2"><label for="eAt2">Atasan 2 ${asal('atasan_2_nama')}</label><input id="eAt2" list="lNama" value="${esc(s.atasan_2_nama || '')}"></div>
      <div class="fld2"><label for="eTk">No BPJS Ketenagakerjaan ${asal('no_bpjs_tk')}</label><input id="eTk" inputmode="numeric" value="${esc(s.no_bpjs_tk || '')}"></div>
      <div class="fld2"><label for="eKes">No BPJS Kesehatan ${asal('no_bpjs_kes')}</label><input id="eKes" inputmode="numeric" value="${esc(s.no_bpjs_kes || '')}"></div>
      <div class="fld2"><label for="eInh">No Mandiri Inhealth ${asal('no_inhealth')}</label><input id="eInh" inputmode="numeric" value="${esc(s.no_inhealth || '')}"></div>
      <div class="fld2"><label for="eAsal">Asal rekrut (Form Transport Cuti) ${asal('asal_rekrut')}</label><input id="eAsal" value="${esc(s.asal_rekrut || '')}"></div>
      <div class="fld2"><label for="eStKel">Status keluarga (K2, TK, …) ${asal('status_keluarga')}</label><input id="eStKel" placeholder="kosong = dihitung dari data keluarga" value="${esc(s.status_keluarga || '')}"></div>
      <datalist id="lDep">${deps.map(d => `<option value="${esc(d)}">`).join('')}</datalist>
      <datalist id="lNama">${nama.map(d => `<option value="${esc(d)}">`).join('')}</datalist>
      <div class="full"><div class="pesan" id="ePesan"></div><div class="tombol3">
        <button class="pbtn" type="submit">${ic('check')}Simpan</button>
        <button class="pbtn sek" type="button" id="eKembali"${s._web.length ? '' : ' disabled'}>${ic('refresh')}Kembalikan semua ke Bioku</button>
        <button class="pbtn sek" type="button" id="eTutup">Tutup</button></div></div>
    </form></div>`;
}

function panelTambahStaf() {
  const unik = a => [...new Set(a.filter(Boolean))].sort();
  const deps = unik(DATA.stafBioku.map(x => x.departemen)), nama = unik(DATA.stafBioku.map(x => x.nama));
  const jk = unik([...DATA.stafBioku.map(x => x.jk), ...DATA.tipe.map(t => t.khusus_jk)]);
  const pt = [...DATA.pt.keys()].length ? [...DATA.pt.entries()] : unik(DATA.stafBioku.map(x => x.perusahaan)).map(k => [k, k]);
  return `<div class="c wide" id="panelTambah"><div class="hrow"><div><h3>Tambah staf</h3>
      <div class="dsub">Untuk staf yang belum ada di Bioku. Bila nanti Bioku punya no karyawan yang sama, data staf ini ditimpa data Bioku saat sinkron.</div></div></div>
    <form id="tForm" class="frm" autocomplete="off">
      <div class="fld2"><label for="tNo">No karyawan</label><input id="tNo" required placeholder="mis. BJA-26xxxxxx"></div>
      <div class="fld2"><label for="tNama">Nama</label><input id="tNama" required></div>
      <div class="fld2"><label for="tNik">NIK</label><input id="tNik"></div>
      <div class="fld2"><label for="tPt">PT</label><select id="tPt" required><option value="">-</option>${pt.map(([k, n]) => `<option value="${esc(k)}">${esc(k)}${n && n !== k ? ' — ' + esc(n) : ''}</option>`).join('')}</select></div>
      <div class="fld2"><label for="tJk">JK</label><select id="tJk"><option value="">-</option>${jk.map(v => `<option>${esc(v)}</option>`).join('')}</select></div>
      <div class="fld2"><label for="tTgl">Tanggal masuk</label><input id="tTgl" type="date" required></div>
      <div class="fld2"><label for="tAngkat">Tanggal pengangkatan</label><input id="tAngkat" type="date"></div>
      <div class="fld2"><label for="tDep">Departemen</label><input id="tDep" list="tlDep"></div>
      <div class="fld2"><label for="tJab">Jabatan</label><input id="tJab"></div>
      <div class="fld2"><label for="tAt1">Atasan 1</label><input id="tAt1" list="tlNama"></div>
      <div class="fld2"><label for="tAt2">Atasan 2</label><input id="tAt2" list="tlNama"></div>
      <div class="fld2"><label for="tStatus">Status</label><select id="tStatus"><option>Aktif</option><option>Non Aktif</option></select></div>
      <datalist id="tlDep">${deps.map(d => `<option value="${esc(d)}">`).join('')}</datalist>
      <datalist id="tlNama">${nama.map(d => `<option value="${esc(d)}">`).join('')}</datalist>
      <div class="full"><div class="pesan" id="tPesan"></div><div class="tombol3">
        <button class="pbtn" type="submit">${ic('check')}Tambah</button>
        <button class="pbtn sek" type="button" id="tTutup">Batal</button></div></div>
    </form></div>`;
}

const HUB_KEL = ['Istri', 'Suami', 'Anak'];
function cariKeluarga(no, kunci) {
  return (DATA.keluarga.get(no) || []).find(k => (k._sumber === 'baru' ? 'w:' + k._web_id : 'b:' + k._bioku_id) === kunci) || null;
}
function formKeluarga(no, kunci) {
  const k = kunci === 'baru' ? { hubungan: 'Anak' } : cariKeluarga(no, kunci) || {};
  const asal = c => k._sumber === 'ubah' ? `<small class="m">Bioku: ${esc((c === 'tgl_lahir' ? L.formatTanggal(k._asli[c]) : k._asli[c]) || '-')}</small>` : '';
  const isian = (id, l, c, extra = '') => `<div class="fld2"><label for="${id}">${l} ${asal(c)}</label><input id="${id}" value="${esc(k[c] || '')}" ${extra}></div>`;
  return `<form id="kForm" class="frm kform" autocomplete="off">
    <div class="fld2"><label for="kHub">Hubungan ${asal('hubungan')}</label><input id="kHub" list="lHub" value="${esc(k.hubungan || '')}"></div>
    ${isian('kNama', 'Nama', 'nama', 'required')}
    <div class="fld2"><label for="kJk">JK ${asal('jk')}</label><select id="kJk">${['', 'Laki-laki', 'Perempuan'].map(v =>
      `<option value="${v}"${(k.jk || '') === v ? ' selected' : ''}>${v || '-'}</option>`).join('')}${k.jk && !['Laki-laki', 'Perempuan'].includes(k.jk) ? `<option selected>${esc(k.jk)}</option>` : ''}</select></div>
    ${isian('kTgl', 'Tanggal lahir', 'tgl_lahir', 'type="date"')}
    ${isian('kKes', 'No BPJS Kesehatan', 'no_bpjs_kes', 'inputmode="numeric"')}
    ${isian('kInh', 'No Mandiri Inhealth', 'no_inhealth', 'inputmode="numeric"')}
    <div class="fld2"><label class="kkuliah"><input type="checkbox" id="kKul"${k.kuliah ? ' checked' : ''}> Masih kuliah/sekolah</label><small class="m">Anak 21 tahun ke atas dicoret di Form Transport Cuti, kecuali dicentang (sampai 25 tahun).</small></div>
    <datalist id="lHub">${HUB_KEL.map(h => `<option value="${h}">`).join('')}</datalist>
    <div class="full"><div class="pesan" id="kPesan"></div><div class="tombol3">
      <button class="pbtn" type="submit">${ic('check')}${kunci === 'baru' ? 'Tambah' : 'Simpan'}</button>
      ${k._sumber === 'ubah' ? `<button class="pbtn sek" type="button" data-kkembali>${ic('refresh')}Kembalikan ke Bioku</button>` : ''}
      <button class="pbtn sek" type="button" data-kbatal>Batal</button></div></div>
  </form>`;
}

function panelDetailStaf(no) {
  const s = DATA.stafMap.get(no); if (!s) return '';
  const kv = (l, v, k) => `<div class="kv"><span>${l}${k && s._web.includes(k) ? ' <small class="webtag">diubah di web</small>' : ''}</span><b>${esc(v || '-')}</b></div>`;
  const kel = DATA.keluarga.get(no) || [], uk = UI.staf.kel;
  const kunciKel = k => k._sumber === 'baru' ? 'w:' + k._web_id : 'b:' + k._bioku_id;
  const tagKel = k => k._sumber === 'bioku' ? '' : `<div class="dsub webtag">${k._sumber === 'baru' ? 'ditambah di web' : 'diubah di web'}</div>`;
  return `<div class="c wide" id="panelDetail"><div class="hrow"><div><h3>${esc(s.nama)}</h3>
      <div class="dsub">${esc(s.no_karyawan)} · NIK ${esc(s.nik || '-')} · ${esc(DATA.pt.get(s.perusahaan) || s.perusahaan || '-')}</div></div></div>
    <div class="detail2">
      <div>${kv('Departemen', s.departemen)}${kv('Jabatan', s.jabatan)}${kv('Status', s.status)}${kv('Tanggal masuk', L.formatTanggal(s.tgl_join), 'tgl_join')}${kv('Tanggal pengangkatan', L.formatTanggal(s.tgl_diangkat), 'tgl_diangkat')}
        ${kv('Atasan 1', s.atasan_1_nama)}${kv('Atasan 2', s.atasan_2_nama)}</div>
      <div>${kv('No BPJS Ketenagakerjaan', s.no_bpjs_tk, 'no_bpjs_tk')}${kv('No BPJS Kesehatan', s.no_bpjs_kes, 'no_bpjs_kes')}${kv('No Mandiri Inhealth', s.no_inhealth, 'no_inhealth')}${kv('Asal rekrut', s.asal_rekrut, 'asal_rekrut')}${kv('Status keluarga', s.status_keluarga, 'status_keluarga')}</div>
    </div>
    <div class="hrow kelhead"><h4 class="sub-h">Keluarga (${kel.length})</h4>${uk ? '' : `<button class="mbtn" type="button" data-ktambah>${ic('plus')}Tambah anggota</button>`}</div>
    ${uk ? formKeluarga(no, uk) : ''}
    ${kel.length ? `<div class="tblwrap"><table class="t" id="kTabel"><thead><tr><th>HUBUNGAN</th><th>NAMA</th><th>JK</th><th>TGL LAHIR</th><th>BPJS KESEHATAN</th><th>MANDIRI INHEALTH</th><th></th></tr></thead><tbody>
      ${kel.map(k => `<tr data-kkey="${esc(kunciKel(k))}"><td>${esc(k.hubungan || '-')}</td><td><b>${esc(k.nama || '-')}</b>${k.kuliah ? ' <small class="webtag">kuliah/sekolah</small>' : ''}${tagKel(k)}</td><td>${esc(k.jk || '-')}</td><td>${L.formatTanggal(k.tgl_lahir)}</td>
        <td>${esc(k.no_bpjs_kes || '-')}</td><td>${esc(k.no_inhealth || '-')}</td>
        <td class="aksi"><button class="mbtn" type="button" data-kubah>Ubah</button> <button class="mbtn bad" type="button" data-khapus>Hapus</button></td></tr>`).join('')}</tbody></table></div>`
      : '<div class="kosong kecil">Belum ada data keluarga.</div>'}
    ${(DATA.kelHapus.get(no) || []).length ? `<div class="dsub">${DATA.kelHapus.get(no).length} anggota dari Bioku dihapus di web.
      <button class="mbtn" type="button" data-kpulih>${ic('refresh')}Tampilkan lagi</button></div>` : ''}
    <div class="tombol3"><button class="pbtn sek" type="button" data-dedit>${ic('check')}Edit</button>
      <button class="pbtn sek" type="button" data-dkartu>${ic('file')}Kartu Cuti</button>
      <button class="pbtn sek" type="button" data-dtutup>Tutup</button></div></div>`;
}

function halStaf(pg) {
  const u = UI.staf;
  pg.innerHTML = `<div class="g">${u.baru ? panelTambahStaf() : u.edit ? panelEditStaf(u.edit) : u.detail ? panelDetailStaf(u.detail) : ''}<div class="c wide">
    <div class="alat">
      <label class="csearch">${ic('search')}<input id="sCari" placeholder="Cari nama, no karyawan, NIK..." value="${esc(u.cari)}"></label>
      <div class="chips" id="sStatus">${[['Aktif', 'Aktif'], ['lain', 'Tidak aktif'], ['', 'Semua']].map(([v, l]) => `<button data-v="${v}" class="${u.status === v ? 'on' : ''}">${l}</button>`).join('')}</div>
      <button class="mbtn" type="button" id="sTambah"${u.baru ? ' disabled' : ''}>${ic('plus')}Tambah staf</button>
    </div>
    <div class="tblwrap" id="sTabel"></div></div></div>`;
  const isi = () => {
    const rows = L.saringStaf(DATA.staf, u.cari).filter(s =>
      !u.status || (u.status === 'Aktif' ? s.status === 'Aktif' : s.status !== 'Aktif'));
    pg.querySelector('#sTabel').innerHTML = rows.length ? `<table class="t"><thead><tr>
        <th>NO</th><th>NIK</th><th>NAMA</th><th>PT</th><th>DEPARTEMEN</th><th>JABATAN</th><th>STATUS</th><th class="r">SISA CT</th>${L.HAK_DOK.map(([, l, j]) => `<th class="cek" title="${j}">${l.toUpperCase()}</th>`).join('')}<th></th></tr></thead><tbody>
      ${rows.map(s => { const sd = DATA.saldo.get(s.no_karyawan); return `<tr data-no="${esc(s.no_karyawan)}"><td>${esc(s.no_karyawan)}</td><td>${esc(s.nik || '-')}</td>
        <td><b>${esc(s.nama)}</b>${L.dariWeb(s) ? '<div class="dsub webtag">ditambah di web</div>' : ''}${s._web.length ? `<div class="dsub webtag" title="${esc(s._web.map(k => LABEL_KOLOM[k]).join(', '))}">diubah di web</div>` : ''}</td>
        <td>${esc(s.perusahaan || '-')}</td><td>${esc(s.departemen || '-')}</td><td>${esc(s.jabatan || '-')}</td>
        <td><span class="st ${s.status === 'Aktif' ? 'ok' : 'mut'}">${esc(s.status)}</span></td>
        <td class="r">${sd ? sd.sisa : 0}${sd && sd.sisa_bioku != null && sd.sisa_bioku !== sd.sisa ? `<div class="dsub">Bioku ${sd.sisa_bioku}</div>` : ''}</td>
        ${(h => L.HAK_DOK.map(([k, l, j]) => `<td class="cek"><input type="checkbox" class="hakcek" data-hak="${k}" aria-label="${j}"${h[k] ? ' checked' : ''}></td>`).join(''))(L.hakDokumen(DATA.hak, s.no_karyawan))}
        <td class="aksi"><button class="mbtn" data-edit>Edit</button> <button class="mbtn" data-kartu>Kartu</button></td></tr>`; }).join('')}
      </tbody></table>` : `<div class="kosong">${DATA.staf.length ? 'Tidak ada staf yang cocok.' : 'Belum ada data staf. Jalankan sinkron-staf.sh di WSL.'}</div>`;
  };
  isi();
  const gulirAtas = () => pg.closest('.page')?.scrollTo({ top: 0, behavior: 'smooth' });
  pg.querySelector('#sTambah').addEventListener('click', () => { u.baru = true; u.edit = null; u.detail = null; u.kel = null; render(); gulirAtas(); });
  const tf = pg.querySelector('#tForm');
  if (tf) {
    pg.querySelector('#tTutup').addEventListener('click', () => { u.baru = false; render(); });
    tf.addEventListener('submit', async e => {
      e.preventDefault();
      const v = id => pg.querySelector(id).value, psn = pg.querySelector('#tPesan');
      const h = L.barisStafBaru({ no_karyawan: v('#tNo'), nama: v('#tNama'), nik: v('#tNik'), perusahaan: v('#tPt'), jk: v('#tJk'),
        tgl_join: v('#tTgl'), tgl_diangkat: v('#tAngkat'), departemen: v('#tDep'), jabatan: v('#tJab'), atasan_1_nama: v('#tAt1'), atasan_2_nama: v('#tAt2'),
        status: v('#tStatus') }, DATA.staf, new Date().toISOString());
      if (h.galat) { psn.textContent = h.galat; psn.classList.add('bad'); return; }
      const btn = tf.querySelector('[type=submit]'); btn.disabled = true;
      const { error } = await sb.from('staf').insert(h.row);
      btn.disabled = false;
      if (error) {
        psn.textContent = error.code === '23505' ? `No karyawan ${h.row.no_karyawan} sudah ada.` : 'Gagal menambah: ' + error.message;
        psn.classList.add('bad'); return;
      }
      toast2('Staf ' + h.row.nama + ' ditambah.');
      u.baru = false; u.detail = h.row.no_karyawan; u.cari = '';
      await muatData();
    });
  }
  pg.querySelector('#sCari').addEventListener('input', e => { u.cari = e.target.value; isi(); });
  pg.querySelector('#sStatus').addEventListener('click', e => {
    const b = e.target.closest('[data-v]'); if (!b) return;
    u.status = b.dataset.v;
    pg.querySelectorAll('#sStatus button').forEach(x => x.classList.toggle('on', x === b));
    isi();
  });
  pg.querySelector('#sTabel').addEventListener('change', async e => {
    const cb = e.target.closest('[data-hak]'), tr = e.target.closest('tr[data-no]'); if (!cb || !tr) return;
    const no = tr.dataset.no, hak = { ...L.hakDokumen(DATA.hak, no), [cb.dataset.hak]: cb.checked };
    const row = L.barisHak(no, hak);
    cb.disabled = true;
    const { error } = row ? await sb.from('hak_dokumen').upsert({ ...row, diubah_pada: new Date().toISOString() }, { onConflict: 'no_karyawan' })
                          : await sb.from('hak_dokumen').delete().eq('no_karyawan', no);
    cb.disabled = false;
    if (error) { cb.checked = !cb.checked; toast2('Gagal menyimpan centang: ' + error.message); return; }
    if (row) DATA.hak.set(no, row); else DATA.hak.delete(no);
  });
  const pd = pg.querySelector('#panelDetail');
  if (pd) pd.addEventListener('click', async e => {
    if (e.target.closest('[data-dtutup]')) { u.detail = null; u.kel = null; render(); return; }
    if (e.target.closest('[data-ktambah]')) { u.kel = 'baru'; render(); return; }
    if (e.target.closest('[data-kbatal]')) { u.kel = null; render(); return; }
    const ktr = e.target.closest('tr[data-kkey]');
    if (ktr && e.target.closest('[data-kubah]')) { u.kel = ktr.dataset.kkey; render(); return; }
    if (ktr && e.target.closest('[data-khapus]')) {
      const td = e.target.closest('td'); td.dataset.asli = td.innerHTML;
      td.innerHTML = '<button class="mbtn ya" type="button" data-kya>Ya, hapus</button> <button class="mbtn" type="button" data-ktidak>Tidak</button>';
      return;
    }
    if (ktr && e.target.closest('[data-ktidak]')) { const td = e.target.closest('td'); td.innerHTML = td.dataset.asli; return; }
    if (ktr && e.target.closest('[data-kya]')) {
      const k = cariKeluarga(u.detail, ktr.dataset.kkey); if (!k) return;
      const { error } = k._sumber === 'baru'
        ? await sb.from('keluarga_web').delete().eq('id', k._web_id)
        : await sb.from('keluarga_web').upsert({ no_karyawan: u.detail, bioku_id: k._bioku_id, hapus: true, ...Object.fromEntries(L.KOLOM_KEL.map(c => [c, null])),
            diubah_pada: new Date().toISOString() }, { onConflict: 'bioku_id' });
      if (error) { toast2('Gagal menghapus: ' + error.message); return; }
      toast2(k._sumber === 'baru' ? 'Anggota keluarga dihapus.' : 'Anggota keluarga disembunyikan di web (data Bioku tidak berubah).');
      if (u.kel === ktr.dataset.kkey) u.kel = null;
      await muatData(); return;
    }
    if (e.target.closest('[data-kpulih]')) {
      const ids = (DATA.kelHapus.get(u.detail) || []).map(w => w.id); if (!ids.length) return;
      const { error } = await sb.from('keluarga_web').delete().in('id', ids);
      if (error) { toast2('Gagal: ' + error.message); return; }
      toast2('Anggota keluarga dari Bioku ditampilkan lagi.'); await muatData(); return;
    }
    if (e.target.closest('[data-kkembali]')) {
      const k = cariKeluarga(u.detail, u.kel); if (!k || !k._web_id) return;
      const { error } = await sb.from('keluarga_web').delete().eq('id', k._web_id);
      if (error) { toast2('Gagal: ' + error.message); return; }
      toast2('Data keluarga dikembalikan ke Bioku.'); u.kel = null; await muatData(); return;
    }
    if (e.target.closest('[data-dedit]')) { u.edit = u.detail; u.detail = null; u.kel = null; render(); return; }
    if (e.target.closest('[data-dkartu]')) {
      const kd = kartuData(u.detail);
      if (kd) bukaModal({ judul: 'Kartu Cuti — ' + kd.kry.nama, html: K.kartuHtml(kd, KCTX()), bisaUbah: false });
    }
  });
  const kf = pg.querySelector('#kForm');
  if (kf) kf.addEventListener('submit', async e => {
    e.preventDefault();
    const v = id => pg.querySelector(id).value, psn = pg.querySelector('#kPesan');
    const k = u.kel === 'baru' ? null : cariKeluarga(u.detail, u.kel);
    if (u.kel !== 'baru' && !k) { u.kel = null; render(); return; }
    const asli = k && k._sumber !== 'baru' ? (k._asli || k) : null;
    const h = L.barisKeluargaWeb(u.detail, { hubungan: v('#kHub'), nama: v('#kNama'), jk: v('#kJk'), tgl_lahir: v('#kTgl'),
      no_bpjs_kes: v('#kKes'), no_inhealth: v('#kInh'), kuliah: kf.querySelector('#kKul').checked }, asli ? { ...asli, id: k._bioku_id } : null);
    if (h.galat) { psn.textContent = h.galat; psn.classList.add('bad'); return; }
    const kini = new Date().toISOString();
    const { error } = !h.row ? (k._web_id ? await sb.from('keluarga_web').delete().eq('id', k._web_id) : { error: null })
      : k && k._sumber === 'baru' ? await sb.from('keluarga_web').update({ ...h.row, diubah_pada: kini }).eq('id', k._web_id)
      : asli ? await sb.from('keluarga_web').upsert({ ...h.row, diubah_pada: kini }, { onConflict: 'bioku_id' })
      : await sb.from('keluarga_web').insert(h.row);
    if (error) { psn.textContent = 'Gagal menyimpan: ' + error.message; psn.classList.add('bad'); return; }
    toast2(!h.row ? 'Tidak ada yang berbeda dari Bioku — data ikut Bioku.' : u.kel === 'baru' ? 'Anggota keluarga ditambah.' : 'Data keluarga tersimpan.');
    u.kel = null; await muatData();
  });
  pg.querySelector('#sTabel').addEventListener('click', e => {
    const tr = e.target.closest('tr[data-no]'); if (!tr) return;
    const no = tr.dataset.no;
    if (!e.target.closest('button, input, label, a')) { u.detail = no; u.edit = null; u.kel = null; u.baru = false; render(); pg.closest('.page')?.scrollTo({ top: 0, behavior: 'smooth' }); return; }
    if (e.target.closest('[data-edit]')) { u.detail = null; u.edit = no; u.kel = null; u.baru = false; render(); pg.closest('.page')?.scrollTo({ top: 0, behavior: 'smooth' }); return; }
    if (e.target.closest('[data-kartu]')) {
      const kd = kartuData(no);
      if (kd) bukaModal({ judul: 'Kartu Cuti — ' + kd.kry.nama, html: K.kartuHtml(kd, KCTX()), bisaUbah: false });
    }
  });

  const fm = pg.querySelector('#eForm');
  if (!fm) return;
  const asli = DATA.stafBioku.find(x => x.no_karyawan === u.edit);
  pg.querySelector('#eTutup').addEventListener('click', () => { u.edit = null; render(); });
  pg.querySelector('#eKembali').addEventListener('click', async () => {
    const { error } = await sb.from('staf_web').delete().eq('no_karyawan', u.edit);
    if (error) { pg.querySelector('#ePesan').textContent = 'Gagal: ' + error.message; return; }
    toast2('Data staf dikembalikan ke Bioku.');
    await muatData();
  });
  fm.addEventListener('submit', async e => {
    e.preventDefault();
    const v = id => pg.querySelector(id).value;
    const { row, kosong } = L.penimpaDari(asli, { status: v('#eStatus'), jabatan: v('#eJab'), departemen: v('#eDep'),
      atasan_1_nama: v('#eAt1'), atasan_2_nama: v('#eAt2'), tgl_join: v('#eTgl'), tgl_diangkat: v('#eAngkat'),
      no_bpjs_tk: v('#eTk'), no_bpjs_kes: v('#eKes'), no_inhealth: v('#eInh'), asal_rekrut: v('#eAsal'), status_keluarga: v('#eStKel').toUpperCase() });
    const q = kosong
      ? sb.from('staf_web').delete().eq('no_karyawan', u.edit)
      : sb.from('staf_web').upsert({ ...row, diubah_pada: new Date().toISOString() }, { onConflict: 'no_karyawan' });
    const { error } = await q;
    if (error) { pg.querySelector('#ePesan').textContent = 'Gagal menyimpan: ' + error.message; pg.querySelector('#ePesan').classList.add('bad'); return; }
    toast2(kosong ? 'Tidak ada yang berbeda dari Bioku — data ikut Bioku.' : 'Perubahan data staf tersimpan.');
    await muatData();
  });
}

// ---------- Monitoring Dokumen ----------
// Asal rekrut staf (Data Staf / kabupaten Bioku) untuk ditampilkan di isian dokumen Transport Cuti
const asalStaf = no => { const a = (DATA.stafMap.get(no) || {}).asal_rekrut; return a ? a + ' (dari Data Staf)' : ''; };
const dokKosong = jenis => ({ id: null, jenis, no_karyawan: '', nomor_surat: '', tanggal_surat: '', keterangan: '', tgl_dibuat: hariIni(),
  tgl_kirim: '', transportasi: '', penginapan: '', asal_rekrut: '', spk_mulai: '', spk_sampai: '', sewa_dari: '', sewa_sampai: '' });
function panelDokumen(d) {
  const J = L.JENIS_DOK[d.jenis], sewa = d.jenis === 'F-TSRS', tpct = d.jenis === 'F-TPCT';
  const opsi = DATA.staf.slice().sort((a, b) => a.nama.localeCompare(b.nama)).filter(s => s.status === 'Aktif' || s.no_karyawan === d.no_karyawan);
  const isian = (id, label, k, tipe = 'text', extra = '') =>
    `<div class="fld2"><label for="${id}">${label}</label><input id="${id}" type="${tipe}" value="${esc(d[k] || '')}" ${extra}></div>`;
  return `<div class="c wide" id="panelDok"><div class="hrow"><div><h3>${d.id ? 'Ubah' : 'Tambah'} ${esc(J.nama)}</h3>
      <div class="dsub">Status mengikuti tanggal: Dibuat, lalu ${J.kirim} begitu tanggal ${J.kirim.toLowerCase()} diisi.</div></div></div>
    <form id="dkForm" class="frm" autocomplete="off">
      <div class="fld2 full"><label for="dkStaf">Staf</label><select id="dkStaf"><option value="">— pilih staf —</option>${opsi.map(s =>
        `<option value="${esc(s.no_karyawan)}"${s.no_karyawan === d.no_karyawan ? ' selected' : ''}>${esc(s.nama)} · ${esc(s.no_karyawan)}${s.status !== 'Aktif' ? ' (tidak aktif)' : ''}</option>`).join('')}</select></div>
      ${isian('dkNomor', 'Nomor surat', 'nomor_surat')}
      ${isian('dkTglSurat', 'Tanggal surat', 'tanggal_surat', 'date')}
      ${isian('dkDibuat', 'Tanggal dibuat', 'tgl_dibuat', 'date')}
      ${isian('dkKirim', 'Tanggal ' + J.kirim.toLowerCase(), 'tgl_kirim', 'date')}
      ${sewa ? isian('dkSpk1', 'SPK mulai', 'spk_mulai', 'date') + isian('dkSpk2', 'SPK sampai', 'spk_sampai', 'date')
             + isian('dkSewa1', 'Sewa dari', 'sewa_dari', 'date') + isian('dkSewa2', 'Sewa sampai', 'sewa_sampai', 'date') : ''}
      ${isian('dkTrans', 'Transportasi', 'transportasi', 'text', 'list="lTrans"')}
      ${isian('dkInap', 'Penginapan', 'penginapan', 'text', 'list="lInap"')}
      ${tpct ? isian('dkAsal', 'Asal rekrut (kosong = ikut Data Staf)', 'asal_rekrut', 'text', `placeholder="${esc(asalStaf(d.no_karyawan))}"`) : ''}
      <datalist id="lTrans"><option value="Darat"><option value="Laut"><option value="Udara"></datalist>
      <datalist id="lInap"><option value="Ya"><option value="Tidak"></datalist>
      <div class="fld2 full"><label for="dkKet">Keterangan</label><input id="dkKet" value="${esc(d.keterangan || '')}"></div>
      <div class="full"><div class="pesan bad" id="dkPesan"></div><div class="tombol3">
        <button class="pbtn" type="submit">${ic('check')}Simpan</button>
        <button class="pbtn sek" type="button" id="dkTutup">Tutup</button></div></div>
    </form></div>`;
}

function halDokumen(pg) {
  const u = UI.dokumen, J = L.JENIS_DOK[u.jenis], sewa = u.jenis === 'F-TSRS';
  const semuaJenis = DATA.dokumen.filter(d => d.jenis === u.jenis);
  const tahunAda = [...new Set([new Date().getFullYear(), ...semuaJenis.map(d => +String(d.tanggal_surat || d.tgl_dibuat || '').slice(0, 4)).filter(Boolean)])].sort((a, b) => b - a);
  const nDibuat = semuaJenis.filter(d => L.statusDokumen(d) === 'Dibuat').length;
  const chips = (id, pilihan, nilai) => `<div class="chips" id="${id}">${pilihan.map(([v, l]) =>
    `<button data-v="${v}" class="${nilai === v ? 'on' : ''}">${l}</button>`).join('')}</div>`;
  pg.innerHTML = `<div class="g">${u.edit ? panelDokumen(u.edit) : ''}<div class="c wide">
    <div class="alat">
      ${chips('dkJenis', Object.entries(L.JENIS_DOK).map(([k, v]) => [k, v.nama]), u.jenis)}
      <button class="mbtn" id="dkTambah" type="button">${ic('plus')} Tambah</button>
      <span class="dsub">${semuaJenis.length} dokumen · <b>${nDibuat}</b> masih Dibuat · <b>${semuaJenis.length - nDibuat}</b> ${J.kirim}</span>
    </div>
    <div class="alat">
      <label class="csearch">${ic('search')}<input id="dkCari" placeholder="Cari nama, NIK, nomor surat, keterangan..." value="${esc(u.cari)}"></label>
      <select id="dkTahun" aria-label="Tahun"><option value="">Semua tahun</option>${tahunAda.map(t => `<option${String(t) === u.tahun ? ' selected' : ''}>${t}</option>`).join('')}</select>
      ${chips('dkStatus', [['', 'Semua status'], ['Dibuat', 'Dibuat'], [J.kirim, J.kirim]], u.status)}
    </div>
    <div class="tblwrap" id="dkTabel"></div></div></div>`;

  const isi = () => {
    const rows = L.saringDokumen(DATA.dokumen, u, DATA.stafMap)
      .sort((a, b) => String(b.tanggal_surat || b.tgl_dibuat || '').localeCompare(String(a.tanggal_surat || a.tgl_dibuat || '')));
    pg.querySelector('#dkTabel').innerHTML = rows.length ? `<table class="t"><thead><tr>
        <th>NOMOR SURAT</th><th>STAF</th><th>TGL SURAT</th><th>DIBUAT</th><th>${J.kirim.toUpperCase()}</th>
        ${sewa ? '<th>SPK</th><th>SEWA</th>' : ''}<th>TRANSPORT</th><th>PENGINAPAN</th><th>STATUS</th><th>KETERANGAN</th><th></th></tr></thead><tbody>
      ${rows.map(d => { const s = DATA.stafMap.get(d.no_karyawan) || {}; const st = L.statusDokumen(d); return `<tr data-id="${d.id}">
        <td>${esc(d.nomor_surat || '-')}${d.bioku_id ? '<div class="dsub">dari Bioku</div>' : ''}</td>
        <td><b>${esc(s.nama || d.no_karyawan)}</b><div class="dsub">${esc(d.no_karyawan)}</div></td>
        <td>${L.formatTanggal(d.tanggal_surat)}</td><td>${L.formatTanggal(d.tgl_dibuat)}</td><td>${L.formatTanggal(d.tgl_kirim)}</td>
        ${sewa ? `<td>${L.formatTanggal(d.spk_mulai)} – ${L.formatTanggal(d.spk_sampai)}</td><td>${L.formatTanggal(d.sewa_dari)} – ${L.formatTanggal(d.sewa_sampai)}</td>` : ''}
        <td>${esc(d.transportasi || '-')}</td><td>${esc(d.penginapan || '-')}</td>
        <td><span class="st ${st === 'Dibuat' ? 'warn' : 'ok'}">${st}</span></td>
        <td class="wrap m">${esc(d.keterangan || '')}</td>
        <td class="aksi">${d.jenis === 'F-TPCT' ? '<button class="mbtn" data-print>Print</button> ' : ''}<button class="mbtn" data-edit>Edit</button> <button class="mbtn bad" data-hapus>Hapus</button></td></tr>`; }).join('')}
      </tbody></table>` : `<div class="kosong">Belum ada ${esc(J.nama)} yang cocok dengan saringan.</div>`;
  };
  isi();

  pg.querySelector('#dkJenis').addEventListener('click', e => {
    const b = e.target.closest('[data-v]'); if (!b) return;
    u.jenis = b.dataset.v; u.status = ''; u.edit = null; render();
  });
  pg.querySelector('#dkTambah').addEventListener('click', () => { u.edit = dokKosong(u.jenis); render(); });
  pg.querySelector('#dkCari').addEventListener('input', e => { u.cari = e.target.value; isi(); });
  pg.querySelector('#dkTahun').addEventListener('change', e => { u.tahun = e.target.value; isi(); });
  pg.querySelector('#dkStatus').addEventListener('click', e => {
    const b = e.target.closest('[data-v]'); if (!b) return;
    u.status = b.dataset.v; pg.querySelectorAll('#dkStatus button').forEach(x => x.classList.toggle('on', x === b)); isi();
  });
  pg.querySelector('#dkTabel').addEventListener('click', async e => {
    const tr = e.target.closest('tr[data-id]'); if (!tr) return;
    const id = Number(tr.dataset.id), td = tr.querySelector('td.aksi');
    if (e.target.closest('[data-print]')) {
      const d = DATA.dokumen.find(x => x.id === id), html = formTransport(d);
      bukaModal({ judul: 'Form Transport Cuti — ' + (DATA.stafMap.get(d.no_karyawan)?.nama || d.no_karyawan), html, cetak: { html } });
      return;
    }
    if (e.target.closest('[data-edit]')) {
      const d = DATA.dokumen.find(x => x.id === id);
      u.edit = { ...dokKosong(d.jenis), ...Object.fromEntries(Object.entries(d).map(([k, v]) => [k, v ?? ''])) };
      render(); pg.closest('.page')?.scrollTo({ top: 0, behavior: 'smooth' }); return;
    }
    if (e.target.closest('[data-hapus]')) {
      td.dataset.asli = td.innerHTML;
      td.innerHTML = '<button class="mbtn ya" data-ya>Ya, hapus</button> <button class="mbtn" data-tidak>Tidak</button>';
    } else if (e.target.closest('[data-tidak]')) {
      td.innerHTML = td.dataset.asli;
    } else if (e.target.closest('[data-ya]')) {
      const { error } = await sb.from('dokumen_staf').delete().eq('id', id);
      if (error) { toast2('Gagal menghapus: ' + error.message); td.innerHTML = td.dataset.asli; return; }
      toast2('Dokumen dihapus.');
      await muatData();
    }
  });

  const fm = pg.querySelector('#dkForm');
  if (!fm) return;
  pg.querySelector('#dkTutup').addEventListener('click', () => { u.edit = null; render(); });
  const asalEl = pg.querySelector('#dkAsal');
  if (asalEl) pg.querySelector('#dkStaf').addEventListener('change', e => { asalEl.placeholder = asalStaf(e.target.value); });
  fm.addEventListener('submit', async e => {
    e.preventDefault();
    const v = id => { const el = pg.querySelector(id); return el ? el.value.trim() : ''; };
    const d = u.edit;
    const row = { jenis: d.jenis, no_karyawan: v('#dkStaf'), nomor_surat: v('#dkNomor') || null, tanggal_surat: v('#dkTglSurat') || null,
      tgl_dibuat: v('#dkDibuat') || null, tgl_kirim: v('#dkKirim') || null, transportasi: v('#dkTrans') || null,
      penginapan: v('#dkInap') || null, keterangan: v('#dkKet') || null };
    if (d.jenis === 'F-TPCT') row.asal_rekrut = v('#dkAsal') || null;
    if (d.jenis === 'F-TSRS') Object.assign(row, { spk_mulai: v('#dkSpk1') || null, spk_sampai: v('#dkSpk2') || null,
      sewa_dari: v('#dkSewa1') || null, sewa_sampai: v('#dkSewa2') || null });
    const salah = !row.no_karyawan ? 'Pilih staf.'
      : (row.spk_mulai && row.spk_sampai && row.spk_sampai < row.spk_mulai) ? 'SPK sampai tidak boleh sebelum SPK mulai.'
      : (row.sewa_dari && row.sewa_sampai && row.sewa_sampai < row.sewa_dari) ? 'Sewa sampai tidak boleh sebelum sewa dari.'
      : (row.tgl_dibuat && row.tgl_kirim && row.tgl_kirim < row.tgl_dibuat) ? `Tanggal ${L.JENIS_DOK[d.jenis].kirim.toLowerCase()} tidak boleh sebelum tanggal dibuat.` : '';
    if (salah) { pg.querySelector('#dkPesan').textContent = salah; return; }
    const q = d.id ? sb.from('dokumen_staf').update({ ...row, diubah_pada: new Date().toISOString() }).eq('id', d.id)
                   : sb.from('dokumen_staf').insert(row);
    const { error } = await q;
    if (error) { pg.querySelector('#dkPesan').textContent = 'Gagal menyimpan: ' + error.message; return; }
    toast2(d.id ? 'Dokumen diperbarui.' : 'Dokumen ditambahkan.');
    u.edit = null;
    await muatData();
  });
}

/* Form Permohonan Transport Cuti (F-TPCT) dari satu baris dokumen. Kop = PT staf terdaftar.
   Diperiksa = Atasan 2 staf, bila kosong Atasan 1 (jabatan dari Data Staf), Disetujui = Direktur PT; Head Office: Diperiksa = approver HR-GA PT,
   Disetujui = HR Dept Head dari Setting. */
function formTransport(d) {
  const s = DATA.stafMap.get(d.no_karyawan) || { no_karyawan: d.no_karyawan };
  const a = DATA.atur, pt = s.perusahaan;
  const namaAtasan = String(s.atasan_2_nama || '').trim() || String(s.atasan_1_nama || '').trim();
  const samaNama = x => String(x.nama || '').trim().toLowerCase() === namaAtasan.toLowerCase();
  const atasan = namaAtasan ? (DATA.staf.find(x => samaNama(x) && x.status === 'Aktif') || DATA.staf.find(samaNama)) : null;
  return T.htmlTransport(T.nilaiTransport({ dok: d, staf: s, keluarga: DATA.keluarga.get(d.no_karyawan) || [], ttd: {
    atasan: { nama: namaAtasan, jabatan: atasan?.jabatan || '' },
    direktur: { nama: DATA.ttd.get(pt + '|Direktur') || '', jabatan: 'Direktur' },
    hrga: { nama: DATA.ttd.get(pt + '|HR-GA') || '', jabatan: DATA.ttdJabatan.get(pt + '|HR-GA') || '' },
    hrHead: { nama: a.tpct_hr_head_nama || '', jabatan: a.tpct_hr_head_jabatan || '' },
  } }));
}

// ---------- Jatuh Tempo Transport Cuti ----------
const JT_STATUS = {
  lewat: { l: 'Terlewat', c: 'bad', urut: 0 },
  ajukan: { l: 'Waktunya ajukan', c: 'warn', urut: 1 },
  nanti: { l: 'Belum waktunya', c: 'mut', urut: 2 },
  sudah: { l: 'Sudah diajukan', c: 'ok', urut: 3 },
  tanpa: { l: 'Tanpa tgl masuk', c: 'mut', urut: 4 },
};
function halTransport(pg) {
  const u = UI.transport, hari = hariIni();
  const tanpaHak = DATA.staf.filter(s => s.status === 'Aktif' && !L.hakDokumen(DATA.hak, s.no_karyawan).tr_ct).length;
  const semua = L.jatuhTempoTransport(DATA.staf.filter(s => L.hakDokumen(DATA.hak, s.no_karyawan).tr_ct), DATA.dokumen, hari);
  const n = k => semua.filter(r => r.status === k).length;
  const pilihan = [['perlu', `Perlu tindakan (${n('lewat') + n('ajukan')})`], ['lewat', `Terlewat (${n('lewat')})`], ['ajukan', `Waktunya ajukan (${n('ajukan')})`],
    ['nanti', `Belum waktunya (${n('nanti')})`], ['sudah', `Sudah diajukan (${n('sudah')})`], ['', `Semua (${semua.length})`]];
  pg.innerHTML = `<div class="g"><div class="c wide">
    <div class="alat"><span class="dsub">Transport cuti diajukan mulai 30 hari sebelum ulang tahun masa kerja (tanggal masuk + n tahun). Dokumen Transport Cuti dihitung untuk ulang tahun yang jendelanya memuat tanggal suratnya: 90 hari sebelum sampai 275 hari sesudah. Staf aktif yang dicentang Tr_CT di Data Staf${tanpaHak ? ` (${tanpaHak} staf tidak dicentang, disembunyikan)` : ''}.</span></div>
    <div class="alat">
      <label class="csearch">${ic('search')}<input id="jtCari" placeholder="Cari nama, no karyawan, PT..." value="${esc(u.cari)}"></label>
      <div class="chips" id="jtStatus">${pilihan.map(([v, l]) => `<button data-v="${v}" class="${u.status === v ? 'on' : ''}">${l}</button>`).join('')}</div>
    </div>
    <div class="tblwrap" id="jtTabel"></div></div></div>`;
  const ket = r => (r.status === 'lewat' ? `lewat ${-r.sisa} hari · catat s.d. ${L.formatTanggal(r.batas)}`
    : r.status === 'tanpa' ? 'isi tanggal masuk di Data Staf'
    : r.sisa === 0 ? 'hari ini' : `${r.sisa} hari lagi`) + (r.hangus ? `<br>tahun ke-${r.hangus} tidak diajukan` : '');
  const isi = () => {
    const k = u.cari.trim().toLowerCase();
    const rows = semua.filter(r => (!u.status || (u.status === 'perlu' ? (r.status === 'lewat' || r.status === 'ajukan') : r.status === u.status)))
      .map(r => ({ ...r, s: DATA.stafMap.get(r.no_karyawan) || {} }))
      .filter(r => !k || [r.s.nama, r.s.nik, r.no_karyawan, r.s.perusahaan, r.s.departemen].some(v => v && String(v).toLowerCase().includes(k)))
      .sort((a, b) => JT_STATUS[a.status].urut - JT_STATUS[b.status].urut || (a.sisa ?? 0) - (b.sisa ?? 0));
    pg.querySelector('#jtTabel').innerHTML = rows.length ? `<table class="t"><thead><tr>
        <th>STAF</th><th>PT</th><th>TGL MASUK</th><th class="r">MASA KERJA</th><th>ULANG TAHUN</th><th>MULAI AJUKAN</th><th>STATUS</th><th>DOKUMEN</th><th></th></tr></thead><tbody>
      ${rows.map(r => { const st = JT_STATUS[r.status], d = r.dok || r.terakhir; return `<tr data-no="${esc(r.no_karyawan)}">
        <td><b>${esc(r.s.nama || r.no_karyawan)}</b><div class="dsub">${esc(r.no_karyawan)}${r.s.departemen ? ' · ' + esc(r.s.departemen) : ''}</div></td>
        <td>${esc(r.s.perusahaan || '-')}</td><td>${L.formatTanggal(r.tgl_join)}</td>
        <td class="r">${r.ke ? r.ke + ' th' : '-'}</td><td>${L.formatTanggal(r.ultah)}</td><td>${L.formatTanggal(r.mulai)}</td>
        <td><span class="st ${st.c}">${st.l}</span><div class="dsub">${ket(r)}</div></td>
        <td>${d ? `${esc(d.nomor_surat || '-')}<div class="dsub">${r.dok ? '' : 'terakhir '}${L.formatTanggal(d.tanggal_surat || d.tgl_kirim || d.tgl_dibuat)}</div>` : '<span class="dsub">belum ada</span>'}</td>
        <td class="aksi">${r.status === 'lewat' || r.status === 'ajukan' ? '<button class="mbtn" data-catat>Catat</button>' : ''}</td></tr>`; }).join('')}
      </tbody></table>` : `<div class="kosong">Tidak ada staf yang cocok dengan saringan.</div>`;
  };
  isi();
  pg.querySelector('#jtCari').addEventListener('input', e => { u.cari = e.target.value; isi(); });
  pg.querySelector('#jtStatus').addEventListener('click', e => {
    const b = e.target.closest('[data-v]'); if (!b) return;
    u.status = b.dataset.v; pg.querySelectorAll('#jtStatus button').forEach(x => x.classList.toggle('on', x === b)); isi();
  });
  pg.querySelector('#jtTabel').addEventListener('click', e => {
    const tr = e.target.closest('tr[data-no]');
    if (!tr || !e.target.closest('[data-catat]')) return;
    Object.assign(UI.dokumen, { jenis: 'F-TPCT', status: '', edit: { ...dokKosong('F-TPCT'), no_karyawan: tr.dataset.no } });
    pilih('dokumen');
  });
}

// ---------- Report Kehadiran ----------
const NAMA_BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
function dataKehadiran() {
  const u = UI.kehadiran;
  const r = L.laporanKehadiran({ staf: DATA.staf, web: DATA.cuti, bioku: DATA.riwayat, bulan: u.bulan, hari: hariIni() });
  const k = u.cari.trim().toLowerCase();
  r.baris = r.baris.filter(b => (!u.pt || b.perusahaan === u.pt) &&
    (!k || [b.nama, b.nik, b.no_karyawan, b.departemen].some(v => v && String(v).toLowerCase().includes(k))));
  return r;
}
// tahun yang bisa dipilih: dari cuti tertua sampai tahun depan
function tahunKehadiran() {
  const th = [...DATA.cuti, ...DATA.riwayat].map(c => Number(String(c.mulai || '').slice(0, 4))).filter(Boolean);
  const kini = Number(hariIni().slice(0, 4)), awal = Math.max(Math.min(kini, ...th), kini - 15), pilih = Number(UI.kehadiran.bulan.slice(0, 4));
  const out = []; for (let t = Math.max(kini + 1, pilih); t >= Math.min(awal, pilih); t--) out.push(String(t));
  return out;
}
const namaKode = x => { const n = DATA.tipeMap.get(x)?.nama || ''; return n.toUpperCase().startsWith(x.toUpperCase()) ? n : (n ? `${x} - ${n}` : x); };
const judulBulan = b => `${NAMA_BULAN[Number(b.slice(5)) - 1]} ${b.slice(0, 4)}`;
function halKehadiran(pg) {
  const u = UI.kehadiran;
  const pts = [...new Set(DATA.staf.map(s => s.perusahaan).filter(Boolean))].sort();
  pg.innerHTML = `<div class="g"><div class="c wide">
    <div class="alat">
      <select id="khBln" aria-label="Bulan">${NAMA_BULAN.map((b, i) => `<option value="${String(i + 1).padStart(2, '0')}"${Number(u.bulan.slice(5)) === i + 1 ? ' selected' : ''}>${b}</option>`).join('')}</select>
      <select id="khThn" aria-label="Tahun">${tahunKehadiran().map(t => `<option${t === u.bulan.slice(0, 4) ? ' selected' : ''}>${t}</option>`).join('')}</select>
      <select id="khPt" aria-label="PT"><option value="">Semua PT</option>${pts.map(p => `<option${p === u.pt ? ' selected' : ''}>${esc(p)}</option>`).join('')}</select>
      <label class="csearch">${ic('search')}<input id="khCari" placeholder="Cari nama, NIK, departemen..." value="${esc(u.cari)}"></label>
      <button class="pbtn kh-x" type="button" id="khExcel">${ic('download')}Export Excel</button>
    </div>
    <div class="dsub">H = hadir (tidak cuti). Kode lain = realisasi cuti dari pengajuan web dan riwayat Bioku yang tidak batal. Kolom hari Minggu berwarna merah; kosong = sebelum tanggal masuk atau belum terjadi.</div>
    <div id="khIsi"></div></div></div>`;
  const isi = () => {
    const r = dataKehadiran();
    pg.querySelector('#khIsi').innerHTML = r.baris.length ? `<div class="kh-wrap"><table class="kh"><thead><tr>
        <th class="kh-nama">NAMA</th>${r.hari.map(h => `<th class="${h.minggu ? 'mg' : ''}"><span>${HARI_PENDEK[new Date(h.tgl + 'T00:00:00Z').getUTCDay()]}</span>${h.d}</th>`).join('')}
        <th class="kh-j">H</th><th class="kh-j">CUTI</th></tr></thead><tbody>
      ${r.baris.map(b => { const cuti = Object.entries(b.jumlah).filter(([x]) => x !== 'H');
        return `<tr><td class="kh-nama"><b>${esc(b.nama)}</b><div class="dsub">${esc(b.nik || b.no_karyawan)} · ${esc(b.perusahaan || '-')}</div></td>
        ${b.sel.map((v, i) => `<td class="${r.hari[i].minggu ? 'mg ' : ''}${v === 'H' ? 'h' : v ? 'ct' : ''}">${esc(v)}</td>`).join('')}
        <td class="kh-j">${b.jumlah.H || 0}</td><td class="kh-j" title="${esc(cuti.map(([x, n]) => x + ' ' + n).join(', '))}">${cuti.reduce((a, [, n]) => a + n, 0)}${cuti.length ? `<div class="dsub">${esc(cuti.map(([x, n]) => x + ' ' + n).join(', '))}</div>` : ''}</td></tr>`; }).join('')}
      </tbody></table></div>
      <div class="dsub">${r.baris.length} staf · ${esc(judulBulan(u.bulan))}${r.kode.length ? ' · kode cuti bulan ini: ' + r.kode.map(x => esc(namaKode(x))).join(', ') : ''}</div>`
      : '<div class="kosong">Tidak ada staf yang cocok.</div>';
  };
  isi();
  const gantiBulan = () => { u.bulan = `${pg.querySelector('#khThn').value}-${pg.querySelector('#khBln').value}`; isi(); };
  pg.querySelector('#khBln').addEventListener('change', gantiBulan);
  pg.querySelector('#khThn').addEventListener('change', gantiBulan);
  pg.querySelector('#khPt').addEventListener('change', e => { u.pt = e.target.value; isi(); });
  pg.querySelector('#khCari').addEventListener('input', e => { u.cari = e.target.value; isi(); });
  pg.querySelector('#khExcel').addEventListener('click', exportKehadiran);
}
function exportKehadiran() {
  const u = UI.kehadiran, r = dataKehadiran(), X = window.XLSX_MINI;
  if (!X) { toast2('Pembuat Excel belum termuat. Muat ulang halaman.'); return; }
  if (!r.baris.length) { toast2('Tidak ada data untuk diekspor.'); return; }
  const G = X.GAYA, nh = r.hari.length, awal = 2;            // kolom tanggal mulai sesudah NIK, Nama, Jabatan
  const kepala = ['NIK', 'Nama', 'Jabatan', ...r.hari.map(h => h.d), 'H', ...r.kode, 'Total Cuti'];
  const sub = ['', '', '', ...r.hari.map(h => HARI_PENDEK[new Date(h.tgl + 'T00:00:00Z').getUTCDay()]), '', ...r.kode.map(() => ''), ''];
  const baris = [
    [`Report Kehadiran Staf — ${judulBulan(u.bulan)}${u.pt ? ' — ' + u.pt : ''}`],
    [`H = hadir; kode lain = realisasi cuti. Dibuat ${L.formatTanggal(hariIni())}.`],
    kepala, sub,
    ...r.baris.map(b => [b.nik || b.no_karyawan, b.nama, b.jabatan || '', ...b.sel,
      b.jumlah.H || 0, ...r.kode.map(x => b.jumlah[x] || 0), r.kode.reduce((a, x) => a + (b.jumlah[x] || 0), 0)]),
  ];
  const mg = c => c > awal && c <= awal + nh && r.hari[c - awal - 1].minggu;
  const gaya = (ri, ci, v) => {
    if (ri === 0) return G.judul;
    if (ri === 1) return 0;
    if (ri <= 3) return mg(ci) ? G.kepalaMinggu : G.kepala;
    if (ci > awal && ci <= awal + nh) return v && v !== 'H' ? (mg(ci) ? G.cutiMinggu : G.cuti) : (mg(ci) ? G.minggu : G.biasa);
    if (ci > awal + nh) return G.tebal;
    return 0;
  };
  const lebar = [12, 28, 24, ...r.hari.map(() => 4.6), 5, ...r.kode.map(() => 5.5), 9];
  const isi = X.buatXlsx({ nama: judulBulan(u.bulan), baris, lebar, gaya, beku: { baris: 4, kolom: 3 },
    gabung: [`A1:${X.kolom(kepala.length - 1)}1`, `A2:${X.kolom(kepala.length - 1)}2`] });
  const url = URL.createObjectURL(new Blob([isi], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
  const a = document.createElement('a');
  a.href = url; a.download = `Report Kehadiran ${u.bulan}${u.pt ? ' ' + u.pt : ''}.xlsx`;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  toast2('Excel diunduh.');
}

// ---------- Setting ----------
function halSetting(pg) {
  const u = UI.setting;
  const s = DATA.stafMap.get(u.no);
  const kunci = s ? kunciDari(s) : null;
  const periode = s ? [
    ...DATA.periodeBioku.filter(p => p.kunci === kunci).map(p => ({ ...p, sumber: 'bioku' })),
    ...DATA.periodeWeb.filter(p => p.kunci === kunci).map(p => ({ ...p, sumber: 'web' })),
  ].sort((a, b) => (a.awal || '').localeCompare(b.awal || '') || a.tipe_cuti.localeCompare(b.tipe_cuti)) : [];
  const tipeSaldo = DATA.tipe.filter(t => K.pakaiSaldo(t.kode));
  const a = DATA.atur;
  // nilai bawaan dari Bioku (tanpa penimpa) untuk placeholder
  const kb = (() => { const sv = DATA.atur; DATA.atur = {}; const r = kakiKartu((s || DATA.staf[0] || {}).perusahaan); DATA.atur = sv; return r; })();
  pg.innerHTML = `<div class="g">
    <div class="c wide"><div class="hrow"><div><h3>Saldo Cuti</h3>
      <div class="dsub">Periode dari Bioku hanya bisa dilihat (diubah di Bioku, lalu sinkron). Periode web bisa ditambah dan dihapus di sini; tidak ditimpa sinkron dan ikut dihitung di saldo.</div></div></div>
      <div class="alat" style="margin-top:12px">
        <select id="stStaf" aria-label="Staf" style="min-width:280px"><option value="">— pilih staf —</option>${DATA.staf.map(x =>
          `<option value="${esc(x.no_karyawan)}"${x.no_karyawan === u.no ? ' selected' : ''}>${esc(x.nama)} · ${esc(x.no_karyawan)}${x.status !== 'Aktif' ? ' (tidak aktif)' : ''}</option>`).join('')}</select>
        ${s ? `<span class="dsub">Sisa CT hari ini: <b>${DATA.saldo.get(s.no_karyawan)?.sisa ?? 0}</b></span>` : ''}
      </div>
      ${s ? `<div class="tblwrap"><table class="t"><thead><tr><th>SUMBER</th><th>TIPE</th><th>PERIODE</th><th class="r">HAK</th><th>AWAL</th><th>AKHIR (MATANG)</th><th>HANGUS</th><th>CATATAN</th><th></th></tr></thead><tbody>
        ${periode.length ? periode.map(p => `<tr data-id="${p.id}"><td><span class="st ${p.sumber === 'web' ? 'info' : 'mut'}">${p.sumber === 'web' ? 'Web' : 'Bioku'}</span></td>
          <td>${esc(p.tipe_cuti)}</td><td>${p.periode ?? '-'}</td><td class="r">${p.jumlah}</td><td>${L.formatTanggal(p.awal)}</td><td>${L.formatTanggal(p.akhir)}</td>
          <td>${L.formatTanggal(p.tgl_hangus)}</td><td class="wrap m">${esc(p.catatan || '')}</td>
          <td class="aksi">${p.sumber === 'web' ? '<button class="mbtn bad" data-hapus>Hapus</button>' : ''}</td></tr>`).join('')
          : '<tr><td colspan="9" class="kosong">Belum ada periode cuti untuk staf ini.</td></tr>'}
      </tbody></table></div>
      <h3 style="margin-top:18px;font-size:14px">Tambah periode web</h3>
      <form id="stForm" class="frm" autocomplete="off">
        <div class="fld2"><label for="pwTipe">Tipe</label><select id="pwTipe">${tipeSaldo.map(t => `<option value="${esc(t.kode)}"${t.kode === 'CT' ? ' selected' : ''}>${esc(t.nama)}</option>`).join('')}</select></div>
        <div class="fld2"><label for="pwJumlah">Jumlah hari hak</label><input id="pwJumlah" type="number" min="0" value="12"></div>
        <div class="fld2"><label for="pwAwal">Awal periode</label><input id="pwAwal" type="date"></div>
        <div class="fld2"><label for="pwAkhir">Akhir periode (tanggal matang)</label><input id="pwAkhir" type="date"></div>
        <div class="fld2"><label for="pwHangus">Tanggal hangus (kosong = tidak hangus)</label><input id="pwHangus" type="date"></div>
        <div class="fld2"><label for="pwPeriode">Nomor periode (opsional)</label><input id="pwPeriode" type="number"></div>
        <div class="fld2 full"><label for="pwCatatan">Catatan</label><input id="pwCatatan"></div>
        <div class="full"><div class="pesan bad" id="pwPesan"></div><button class="pbtn" type="submit">${ic('plus')}Tambah periode</button></div>
      </form>` : '<div class="kosong">Pilih staf untuk melihat dan mengatur periode cutinya.</div>'}
    </div>
    <div class="c wide"><div class="hrow"><div><h3>Kaki Kartu Cuti</h3><div class="dsub">Bawaannya diambil dari Bioku: "Dibuat" = pengguna yang login (app_user), "Diperiksa" = approver HR-GA PT staf. Isi kolom di bawah hanya untuk menimpa; kosongkan untuk memakai data Bioku.</div></div></div>
      <form id="atForm" class="frm" autocomplete="off" style="margin-top:6px">
        <div class="fld2"><label for="atDN">Dibuat — nama</label><input id="atDN" value="${esc(a.kartu_dibuat_nama || '')}" placeholder="${esc(kb.dibuat.nama || '(belum ada di Bioku)')}"></div>
        <div class="fld2"><label for="atDJ">Dibuat — jabatan</label><input id="atDJ" value="${esc(a.kartu_dibuat_jabatan || '')}" placeholder="${esc(kb.dibuat.jabatan || '(belum ada di Bioku)')}"></div>
        <div class="fld2"><label for="atPN">Diperiksa — nama</label><input id="atPN" value="${esc(a.kartu_diperiksa_nama || '')}" placeholder="${esc(kb.diperiksa.nama || '(belum ada di Bioku)')}"></div>
        <div class="fld2"><label for="atPJ">Diperiksa — jabatan</label><input id="atPJ" value="${esc(a.kartu_diperiksa_jabatan || '')}" placeholder="${esc(kb.diperiksa.jabatan || '(belum ada di Bioku)')}"></div>
        <div class="full"><button class="pbtn" type="submit">${ic('check')}Simpan</button></div>
      </form></div>
    <div class="c wide"><div class="hrow"><div><h3>Form Transport Cuti</h3><div class="dsub">Penanda tangan "Disetujui" di bagian Persetujuan Head Office (tidak ada di data Bioku). Kop mengikuti PT staf; Diperiksa = Atasan 1 staf, Disetujui = Direktur PT, Askep HRGA = approver HR-GA PT dari Bioku.</div></div></div>
      <form id="tpForm" class="frm" autocomplete="off" style="margin-top:6px">
        <div class="fld2"><label for="tpHN">HR Dept Head — nama</label><input id="tpHN" value="${esc(a.tpct_hr_head_nama || '')}"></div>
        <div class="fld2"><label for="tpHJ">HR Dept Head — jabatan</label><input id="tpHJ" value="${esc(a.tpct_hr_head_jabatan || '')}" placeholder="HR Dept Head"></div>
        <div class="full"><button class="pbtn" type="submit">${ic('check')}Simpan</button></div>
      </form></div>
  </div>`;

  pg.querySelector('#stStaf').addEventListener('change', e => { u.no = e.target.value; render(); });
  const fm = pg.querySelector('#stForm');
  if (fm) fm.addEventListener('submit', async e => {
    e.preventDefault();
    const v = id => pg.querySelector(id).value;
    const row = { kunci, tipe_cuti: v('#pwTipe'), jumlah: Number(v('#pwJumlah')), awal: v('#pwAwal'), akhir: v('#pwAkhir'),
      tgl_hangus: v('#pwHangus') || null, periode: v('#pwPeriode') === '' ? null : Number(v('#pwPeriode')), catatan: v('#pwCatatan').trim() || null };
    const salah = !row.awal || !row.akhir ? 'Isi awal dan akhir periode.'
      : row.akhir < row.awal ? 'Akhir periode tidak boleh sebelum awal.'
      : !(row.jumlah >= 0) ? 'Jumlah hari tidak boleh minus.'
      : (row.tgl_hangus && row.tgl_hangus < row.akhir) ? 'Tanggal hangus tidak boleh sebelum periode matang.' : '';
    if (salah) { pg.querySelector('#pwPesan').textContent = salah; return; }
    const { error } = await sb.from('periode_web').insert(row);
    if (error) { pg.querySelector('#pwPesan').textContent = 'Gagal menyimpan: ' + error.message; return; }
    toast2('Periode web ditambahkan.');
    await muatData();
  });
  pg.querySelector('.tblwrap')?.addEventListener('click', async e => {
    const tr = e.target.closest('tr[data-id]'); if (!tr) return;
    const td = tr.querySelector('td.aksi'), id = Number(tr.dataset.id);
    if (e.target.closest('[data-hapus]')) {
      td.innerHTML = '<button class="mbtn ya" data-ya>Ya, hapus</button> <button class="mbtn" data-tidak>Tidak</button>';
    } else if (e.target.closest('[data-tidak]')) {
      td.innerHTML = '<button class="mbtn bad" data-hapus>Hapus</button>';
    } else if (e.target.closest('[data-ya]')) {
      const { error } = await sb.from('periode_web').delete().eq('id', id);
      if (error) { toast2('Gagal menghapus: ' + error.message); return; }
      toast2('Periode web dihapus.');
      await muatData();
    }
  });
  pg.querySelector('#atForm').addEventListener('submit', async e => {
    e.preventDefault();
    const isian = { kartu_dibuat_nama: '#atDN', kartu_dibuat_jabatan: '#atDJ', kartu_diperiksa_nama: '#atPN', kartu_diperiksa_jabatan: '#atPJ' };
    for (const [kunciAtur, sel] of Object.entries(isian)) {
      const { error } = await sb.from('pengaturan').update({ nilai: pg.querySelector(sel).value.trim() }).eq('kunci', kunciAtur);
      if (error) { toast2('Gagal menyimpan: ' + error.message); return; }
    }
    toast2('Kaki kartu cuti tersimpan.');
    await muatData();
  });
  pg.querySelector('#tpForm').addEventListener('submit', async e => {
    e.preventDefault();
    const isian = { tpct_hr_head_nama: '#tpHN', tpct_hr_head_jabatan: '#tpHJ' };
    for (const [kunciAtur, sel] of Object.entries(isian)) {
      if (!(kunciAtur in DATA.atur)) { toast2('Jalankan migrasi 013 dulu.'); return; }
      const { error } = await sb.from('pengaturan').update({ nilai: pg.querySelector(sel).value.trim() }).eq('kunci', kunciAtur);
      if (error) { toast2('Gagal menyimpan: ' + error.message); return; }
    }
    toast2('Penanda tangan Form Transport Cuti tersimpan.');
    await muatData();
  });
}

// =================== notifikasi + langit (dari tema) ===================
let t2;
function toast2(msg) {
  let el = document.querySelector('.toast2');
  if (!el) { el = document.createElement('div'); el.className = 'toast2'; el.setAttribute('role', 'status'); document.body.appendChild(el); }
  el.textContent = msg; el.classList.add('show'); clearTimeout(t2); t2 = setTimeout(() => el.classList.remove('show'), 2600);
}
const cv = $('#sky'), cx = cv.getContext('2d');
let stars = [];
function sky() {
  cv.width = innerWidth * devicePixelRatio; cv.height = innerHeight * devicePixelRatio;
  stars = Array.from({ length: Math.round(innerWidth * innerHeight / 9000) }, () => ({
    x: Math.random() * cv.width, y: Math.random() * cv.height,
    r: (Math.random() * 1.1 + .25) * devicePixelRatio, a: Math.random() * .7 + .15, s: Math.random() * .002 + .0005, o: Math.random() * 6.3 }));
}
function draw(t) {
  cx.clearRect(0, 0, cv.width, cv.height);
  for (const s of stars) {
    cx.globalAlpha = s.a * (.65 + .35 * Math.sin(t * s.s + s.o));
    cx.beginPath(); cx.arc(s.x, s.y, s.r, 0, 6.283); cx.fillStyle = '#fff'; cx.fill();
  }
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) requestAnimationFrame(draw);
}
sky(); addEventListener('resize', sky); requestAnimationFrame(draw);

mulai();
