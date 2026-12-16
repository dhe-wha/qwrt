/* Form Cuti & Kartu Cuti — salinan aturan aplikasi HRGA Bioku.
   Logikanya disamakan dengan Bioku dan diuji pembanding terhadap kode aslinya (tests/kartu.test.cjs):
   hasil kartuSusun, HTML kartuHtml, dan template form harus sama persis untuk data yang sama.
   Bedanya hanya: data dikirim lewat parameter (bukan variabel global), dan blok periode milik web
   (Setting > Saldo Cuti) diberi tanda "periode web".
   Dipakai index.html (window.KartuCuti) dan uji Node (require). */
(function (akar, buat) {
  if (typeof module === 'object' && module.exports) module.exports = buat();
  else akar.KartuCuti = buat();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const KARTU_BLOK = 5;        // jumlah blok periode di kartu
  const KARTU_BARIS = 10;      // baris bergaris per blok
  const BLN_ID = ['Januari','Februari','Maret','April','Mei','Juni','Juli','Agustus','September','Oktober','November','Desember'];
  const KARTU_BLN = ['Jan','Feb','Mar','Apr','Mei','Jun','Jul','Agu','Sep','Okt','Nov','Des'];
  const KARTU_BLN_PANJANG = BLN_ID;
  const MAKS_RENTANG = 92;     // tiga bulan; lebih dari itu dibuat dua pengajuan
  const PAKAI_SALDO = ['CT', 'CL', 'CP', 'CK'];

  const esc = v => String(v ?? '').replace(/[&<>"']/g, c =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const proper = t => String(t || '').toLowerCase()
    .replace(/(^|[\s./'(-])([a-zà-ÿ])/g, (m, a, b) => a + b.toUpperCase());
  function tglIndo(iso) {
    if (!iso) return '';
    const p = String(iso).slice(0, 10).split('-');
    if (p.length !== 3) return String(iso);
    return String(parseInt(p[2], 10)).padStart(2, '0') + ' ' + BLN_ID[parseInt(p[1], 10) - 1] + ' ' + p[0];
  }
  const tglKartu = s => {
    if (!s) return '';
    const b = Number(String(s).slice(5, 7)) - 1;
    return String(s).slice(8, 10) + ' ' + (KARTU_BLN[b] || '??') + ' ' + String(s).slice(2, 4);
  };
  const tglPanjang = s => {
    if (!s) return '—';
    const b = Number(String(s).slice(5, 7)) - 1;
    return String(s).slice(8, 10) + ' ' + (KARTU_BLN_PANJANG[b] || '') + ' ' + String(s).slice(0, 4);
  };
  const tambahTahun = (s, n) => {
    const d = new Date(s + 'T00:00:00Z');
    if (isNaN(d)) return '';
    d.setUTCFullYear(d.getUTCFullYear() + n);
    return d.toISOString().slice(0, 10);
  };
  const tglLokal = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  const pakaiSaldo = k => PAKAI_SALDO.includes(k);

  /* ================= tanggal yang dicentang ================= */
  function tanggalRentang(a, b) {
    const keluar = [];
    if (!a || !b) return keluar;
    const d1 = new Date(a + 'T00:00:00'), d2 = new Date(b + 'T00:00:00');
    if (isNaN(d1) || isNaN(d2) || d2 < d1) return keluar;
    for (let d = new Date(d1); d <= d2 && keluar.length < MAKS_RENTANG; d.setDate(d.getDate() + 1)) keluar.push(tglLokal(d));
    return keluar;
  }
  // Tanggal cuti sebenarnya: centang paling awal & paling akhir (bukan kotak Mulai/Sampai yang menawarkan rentang).
  function rentangTerpakai(tanggal) {
    const t = Array.isArray(tanggal) ? tanggal : [];
    if (!t.length) return null;
    const u = t.slice().sort();
    return { mulai: u[0], sampai: u[u.length - 1] };
  }

  /* ================= aturan form ================= */
  // Tipe yang boleh dipilih untuk staf: aktif, berlaku Semua/Staf, dan sesuai jenis kelamin bila khusus.
  function tipeBoleh(tipe, jk) {
    return (tipe || []).filter(t => t.aktif !== false && ['Semua', 'Staf'].includes(t.berlaku_untuk || 'Semua')
      && (!t.khusus_jk || t.khusus_jk === jk));
  }
  // Saldo di form: hasil saldo_pada; staf CT yang minus ditambah hak periode yang sedang berjalan
  // pada tanggal itu (supaya angka form = angka kartu). Tipe tanpa saldo selalu 0.
  function saldoForm({ saldo, staf, tipe, periode, tgl }) {
    if (!pakaiSaldo(tipe)) return 0;
    let s = Number(saldo || 0);
    if (s < 0 && staf && tipe === 'CT') {
      const p = (periode || []).filter(x => (x.tipe_cuti || 'CT') === 'CT')
        .find(x => x.awal && x.akhir && x.awal <= tgl && x.akhir >= tgl);
      const berjalan = p ? Number(p.jumlah || 0) : 0;
      if (berjalan > 0) s += berjalan;
    }
    return s;
  }
  // Jatah per kejadian (P21 3 hari, dst.): MENOLAK baris baru / hari yang dinaikkan melewati jatah;
  // MENGINGATKAN baris lama yang sudah lebih dari jatah selama harinya tidak ditambah.
  function cekJatah(tipe, hari, asli) {
    if (!tipe || tipe.jatah == null) return null;
    const jatah = Number(tipe.jatah), n = Number(hari || 0);
    if (!(n > jatah)) return null;
    const warisan = asli != null && n <= Number(asli);
    return {
      tolak: !warisan, jatah, hari: n,
      pesan: warisan
        ? `Baris ini sudah tersimpan ${n} hari sebelum batas jatah dipasang, sedangkan ${tipe.nama} jatahnya ${jatah} hari per kejadian. Masih boleh disimpan selama jumlah harinya tidak ditambah.`
        : `${tipe.nama} jatahnya ${jatah} hari per kejadian, sedangkan yang dicentang ${n} hari. Kurangi tanggal yang dicentang.`,
    };
  }

  /* ================= Form Cuti ================= */
  const TPL_CUTI = `<!DOCTYPE html>
<html lang="id">
<head>
<meta charset="UTF-8"/>
<title>Form Permohonan Cuti / Izin Karyawan</title>
<style>
  * { margin:0; padding:0; box-sizing:border-box; }
  @page { size:A4; margin:0; }
  body { font-family:'Times New Roman', Times, serif; font-size:11pt; color:#000;
         background:#f0f0f0; margin:0; padding:0; }
  @media print { body { background:#fff; } }
  .page { width:210mm; min-height:297mm; margin:20px auto; border:1.5px solid #000;
          padding:18mm 20mm 16mm 20mm; box-sizing:border-box; background:#fff; position:relative; }
  @media print { .page { margin:0 auto; border:1.5px solid #000; } }
  .header { text-align:center; margin-bottom:14px; }
  .header .company { font-size:11pt; font-weight:bold; letter-spacing:.04em; margin-bottom:4px; }
  .header .title { font-size:15pt; font-weight:bold; letter-spacing:.03em; }
  .section-label { font-style:italic; font-size:10pt; margin-bottom:2px; margin-top:10px; }
  .section-title { font-weight:bold; font-style:italic; font-size:11pt; margin-bottom:4px; }
  .data-row { display:flex; align-items:baseline; margin-bottom:7px; font-size:11pt; }
  .data-row .label { width:160px; min-width:160px; }
  .data-row .colon { width:16px; text-align:left; }
  .data-row .value { flex:1; }
  .type-row { display:flex; align-items:center; margin-bottom:7px; font-size:11pt; }
  .type-row .label { width:160px; min-width:160px; }
  .type-row .colon { width:16px; }
  .type-row .value { font-weight:bold; text-align:center; flex:1; }
  .pengajuan-first { display:flex; align-items:baseline; margin-bottom:7px; font-size:11pt; }
  .pengajuan-first .block-label { width:200px; min-width:200px; font-weight:bold; font-style:italic; }
  .pengajuan-first .block-colon { width:12px; }
  .pengajuan-first .sub-label { width:140px; min-width:140px; }
  .pengajuan-first .sub-colon { width:14px; }
  .pengajuan-first .sub-value { display:flex; align-items:baseline; gap:4px; }
  .pengajuan-first .sub-value .number { min-width:24px; text-align:center; }
  .pengajuan-sub { display:flex; align-items:baseline; margin-bottom:7px; font-size:11pt; padding-left:212px; }
  .pengajuan-sub .sub-label { width:140px; min-width:140px; }
  .pengajuan-sub .sub-colon { width:14px; }
  .pengajuan-sub .sub-value { display:flex; align-items:baseline; gap:4px; }
  .pengajuan-sub .sub-value .number { min-width:24px; text-align:center; }
  .spacer { height:6px; }
  table.approval { width:100%; border-collapse:collapse; font-size:10.5pt; table-layout:fixed; }
  table.approval col { width:20%; }
  table.approval th, table.approval td { border:1px solid #000; text-align:center;
                                         padding:2px 4px; overflow:hidden; }
  table.approval .sign-row td { height:72px; vertical-align:middle; text-align:center; padding:4px; }
  table.approval .sign-row td .ttd-text {
    font-family:'Vivaldi','Palatino Linotype','Book Antiqua',Palatino,'URW Palladio L',cursive;
    font-size:20pt; font-style:italic; font-weight:bold; color:#1a237e;
    line-height:1; display:inline-block; transform:rotate(-5deg); }
  table.approval .name-row td { font-size:10pt; padding:2px 4px; }
  table.approval .date-row td { font-size:9pt; text-align:left; padding:2px 6px;
                                white-space:nowrap; }
  .draft-wm { position:absolute; top:44%; left:0; right:0; text-align:center; font-size:64pt;
              font-weight:800; color:rgba(0,0,0,.07); letter-spacing:.12em; }
</style>
</head>
<body>
  <div class="page">
    {Watermark}
    <div class="header">
      <div class="company">{Nama PT}</div>
      <div class="title">FORM PERMOHONAN &nbsp; CUTI / IZIN KARYAWAN</div>
    </div>

    <div class="section-label">Diisi oleh karyawan</div>
    <div class="section-title">Data &nbsp;Pemohon</div>

    <div class="data-row"><span class="label">Nama</span><span class="colon">:</span><span class="value">{Nama}</span></div>
    <div class="data-row"><span class="label">NIK</span><span class="colon">:</span><span class="value">{NIK}</span></div>
    <div class="data-row"><span class="label">Jabatan</span><span class="colon">:</span><span class="value">{Jabatan}</span></div>
    <div class="data-row"><span class="label">Departement / Bagian</span><span class="colon">:</span><span class="value">{Departement}</span></div>
    <div class="data-row"><span class="label">No.Telp / HP</span><span class="colon">:</span><span class="value">{No Telp}</span></div>
    <div class="data-row"><span class="label">Delegasi Tugas Kepada</span><span class="colon">:</span><span class="value">{Delegasi Tugas Kepada}</span></div>
    <div class="data-row"><span class="label">Keterangan Cuti</span><span class="colon">:</span><span class="value">{Keterangan Cuti}</span></div>

    <div class="section-label" style="margin-top:14px">Diisi oleh HRD-SITE dan &nbsp;HO</div>
    <div class="section-title">Data Cuti &nbsp;Karyawan</div>

    <div class="data-row"><span class="label">Tanggal Masuk</span><span class="colon">:</span><span class="value">{Tanggal Masuk}</span></div>
    <div class="data-row"><span class="label">Tanggal Diangkat</span><span class="colon">:</span><span class="value">{Tanggal Diangkat}</span></div>
    <div class="data-row"><span class="label">Tanggal Pengajuan</span><span class="colon">:</span><span class="value">{Tanggal Pengajuan}</span></div>
    <div class="data-row"><span class="label">Catatan HRD</span><span class="colon">:</span><span class="value">{Catatan HRD}</span></div>

    <div class="spacer"></div>

    <div class="type-row"><span class="label">Type Cuti Diajukan</span><span class="colon">:</span>
      <span class="value"><strong>{Type Cuti}</strong></span></div>

    <div class="pengajuan-first">
      <span class="block-label">Pengajuan Cuti Saat Ini</span><span class="block-colon">:</span>
      <span class="sub-label">Saldo Saat Ini</span><span class="sub-colon">:</span>
      <span class="sub-value"><span class="number">{Saldo Saat Ini}</span> Hari</span></div>
    <div class="pengajuan-sub"><span class="sub-label">Mulai Cuti Tanggal</span><span class="sub-colon">:</span>
      <span class="sub-value">{Mulai Cuti}</span></div>
    <div class="pengajuan-sub"><span class="sub-label">Sampai Tanggal</span><span class="sub-colon">:</span>
      <span class="sub-value">{Sampai Tanggal}</span></div>
    <div class="pengajuan-sub"><span class="sub-label">Jumlah Pengambilan</span><span class="sub-colon">:</span>
      <span class="sub-value"><span class="number">{Jumlah Pengambilan}</span> Hari</span></div>
    <div class="pengajuan-sub"><span class="sub-label">Sisa Saldo Cuti</span><span class="sub-colon">:</span>
      <span class="sub-value"><span class="number">{Sisa Saldo Cuti}</span> Hari</span></div>

    <div class="spacer"></div>

    <div class="pengajuan-first">
      <span class="block-label">Pengajuan Cuti Sebelumnya</span><span class="block-colon">:</span>
      <span class="sub-label">Mulai Cuti Tanggal</span><span class="sub-colon">:</span>
      <span class="sub-value">{Mulai Cuti Sebelumnya}</span></div>
    <div class="pengajuan-sub"><span class="sub-label">Sampai Tanggal</span><span class="sub-colon">:</span>
      <span class="sub-value">{Sampai Tanggal Sebelumnya}</span></div>
    <div class="pengajuan-sub"><span class="sub-label">Jumlah Pengambilan</span><span class="sub-colon">:</span>
      <span class="sub-value"><span class="number">{Jumlah Pengambilan Sebelumnya}</span> Hari</span></div>

    <div style="display:flex; align-items:baseline; margin-top:16px; margin-bottom:6px">
      <span style="font-style:italic; font-weight:bold; font-size:11pt; margin-right:8px">Proses Persetujuan Cuti</span>
      <span style="font-size:11pt">:</span>
    </div>

    <table class="approval">
      <colgroup><col/><col/><col/><col/><col/></colgroup>
      <thead>
        <tr><th rowspan="2">Pemohon</th><th colspan="4" style="font-weight:bold">PERSETUJUAN MANAJEMEN</th></tr>
        <tr><th style="font-weight:normal">Atasan 1</th><th style="font-weight:normal">Atasan 2</th>
            <th style="font-weight:normal">Askep HRGA</th><th style="font-weight:normal">Direktur</th></tr>
      </thead>
      <tbody>
        <tr class="sign-row">
          <td><span class="ttd-text">{TTD Karyawan}</span></td>
          <td><span class="ttd-text">{TTD Atasan 1}</span></td>
          <td><span class="ttd-text">{TTD Atasan 2}</span></td>
          <td><span class="ttd-text">{TTD Askep HRGA}</span></td>
          <td><span class="ttd-text">{TTD Direktur}</span></td>
        </tr>
        <tr class="name-row">
          <td>{Nama}</td><td>{Nama Atasan 1}</td><td>{Nama Atasan 2}</td>
          <td>{Nama Askep HRGA}</td><td>{Nama Direktur}</td>
        </tr>
        <tr class="date-row">
          <td>Tgl : {Tanggal Pengajuan}</td><td>Tgl : {Tgl Atasan 1}</td><td>Tgl : {Tgl Atasan 2}</td>
          <td>Tgl : {Tgl Askep HRGA}</td><td>Tgl : {Tgl Direktur}</td>
        </tr>
      </tbody>
    </table>
  </div>
</body>
</html>`;

  /* Nilai isian form. e = pengajuan (dengan tanggal_cuti), k = staf, ptNama = nama PT tanpa "PT",
     ttd = { 'HR-GA': nama, 'Direktur': nama }, riwayat = pengajuan lain orang yang sama (status ≠ batal),
     masing-masing { id, mulai, sampai, jumlah_hari }. */
  function formNilai({ e, k, ptNama, ttd, riwayat, lama }) {
    e = e || {}; k = k || {};
    const r = rentangTerpakai(e.tanggal_cuti);
    const urut = (riwayat || []).filter(x => x.mulai)
      .slice().sort((a, b) => (b.mulai > a.mulai ? 1 : b.mulai < a.mulai ? -1 : 0));
    const s = urut.find(x => (e.id == null || x.id !== e.id) && e.mulai && x.mulai < e.mulai) || {};
    const ttdNama = lv => proper((ttd || {})[lv] || '');
    return {
      'Watermark': e.status === 'draft' ? '<div class="draft-wm">DRAFT</div>' : '',
      'Nama PT': ('PT ' + (ptNama || '')).toUpperCase(),
      'Nama': proper(k.nama || ''), 'NIK': k.nik || '',
      'Jabatan': k.jabatan || '',
      'Departement': k.departemen || k.bagian_nama || '',
      'No Telp': e.no_telp || '', 'Delegasi Tugas Kepada': e.delegasi || '',
      'Keterangan Cuti': e.keterangan || '',
      'Tanggal Masuk': k.tgl_join ? tglIndo(k.tgl_join) : '',
      // Staf: tanggal diangkat = tanggal masuk nomor Non Staf paling awal (kalau ada), selain itu tanggal join.
      'Tanggal Diangkat': (lama && lama.masuk) ? tglIndo(lama.masuk) : (k.tgl_join ? tglIndo(k.tgl_join) : ''),
      'Tanggal Pengajuan': e.tgl_pengajuan ? tglIndo(e.tgl_pengajuan) : '',
      'Catatan HRD': e.catatan_hrd || '', 'Type Cuti': e.type_cuti || '',
      'Saldo Saat Ini': Number(e.saldo_awal || 0),
      'Mulai Cuti': ((r && r.mulai) || e.mulai) ? tglIndo((r && r.mulai) || e.mulai) : '',
      'Sampai Tanggal': ((r && r.sampai) || e.sampai) ? tglIndo((r && r.sampai) || e.sampai) : '',
      'Jumlah Pengambilan': Number(e.jumlah_hari || 0),
      'Sisa Saldo Cuti': Number(e.sisa_saldo || 0),
      // Kosong (bukan 0) kalau belum pernah mengajukan: 0 di kertas terbaca "saldonya habis".
      'Mulai Cuti Sebelumnya': s.mulai ? tglIndo(s.mulai) : '',
      'Sampai Tanggal Sebelumnya': s.sampai ? tglIndo(s.sampai) : '',
      'Jumlah Pengambilan Sebelumnya': s.jumlah_hari != null ? Number(s.jumlah_hari) : '',
      'Nama Atasan 1': proper(k.atasan_1_nama || ''), 'Nama Atasan 2': proper(k.atasan_2_nama || ''),
      'Nama Askep HRGA': ttdNama('HR-GA'), 'Nama Direktur': ttdNama('Direktur'),
      // Tanda tangan dan tanggalnya dibiarkan kosong: form dicetak lalu ditandatangani basah.
      'TTD Karyawan': '', 'TTD Atasan 1': '', 'TTD Atasan 2': '', 'TTD Askep HRGA': '', 'TTD Direktur': '',
      'Tgl Atasan 1': '', 'Tgl Atasan 2': '', 'Tgl Askep HRGA': '', 'Tgl Direktur': '',
    };
  }
  function rakitForm(n) {
    return TPL_CUTI.replace(/\{([A-Za-z0-9_ ]+)\}/g, (m, k) => {
      const v = n[k];
      if (v === undefined) return '';
      return k === 'Watermark' ? String(v) : esc(String(v));   // hanya watermark yang potongan HTML
    });
  }

  /* ================= Kartu Cuti ================= */
  // Lima blok: periode nyata (CT) dulu, sisanya diproyeksikan setahun-setahun.
  function kartuBlok(kry, periode) {
    const nyata = periode.filter(p => (p.tipe_cuti || 'CT') === 'CT');
    const blok = nyata.map(p => ({ awal: p.awal, akhir: p.akhir, hak: p.jumlah, hangus: p.tgl_hangus, proyeksi: false,
      ...(p.web ? { web: true } : {}) }));
    let awal = blok.length ? blok[blok.length - 1].awal : null;
    let akhir = blok.length ? blok[blok.length - 1].akhir : null;
    if (!awal && kry) {
      awal = (kry.level_karyawan === 'Staf' ? kry.tgl_join : (kry.tgl_diangkat || kry.tgl_join)) || null;
      if (awal) { akhir = tambahTahun(awal, 1); blok.push({ awal, akhir, hak: null, proyeksi: true }); }
    }
    while (blok.length < KARTU_BLOK && awal && akhir) {
      awal = tambahTahun(awal, 1); akhir = tambahTahun(akhir, 1);
      blok.push({ awal, akhir, hak: null, proyeksi: true });
    }
    return blok.slice(0, Math.max(KARTU_BLOK, blok.length));
  }

  /* Isi kartu: cuti masuk blok menurut HAK YANG DIPOTONG (paling tua dulu), bukan menurut kapan
     diambil. Utang hari dibawa ke blok berikutnya. Staf: hanya periode yang sudah matang dan belum
     hangus (dicek terhadap tanggal pengajuan bila lebih awal dari mulai; web: blok yang sisanya cukup
     didahulukan), label "cuti 22/23" menang,
     cuti selain CT tetap di blok baris sebelumnya. Hanya CT yang memotong sisa. */
  function kartuSusun(k, periode, ajuan, ctx) {
    const hariIni = ctx.hariIni;
    const blok = kartuBlok(k, periode);
    const dipakai = new Set();
    const isiBlok = blok.map(b => ({
      b, isi: [], bawaan: 0,
      hak: (b.hak == null || b.hak === '') ? 0 : Number(b.hak),
      sisa: (b.hak == null || b.hak === '') ? 0 : Number(b.hak) }));
    const bawaKe = i => {
      const bawa = Math.min(0, isiBlok[i - 1].sisa);
      if (bawa < isiBlok[i].bawaan) { isiBlok[i].sisa += bawa - isiBlok[i].bawaan; isiBlok[i].bawaan = bawa; }
    };
    const stafKartu = k.level_karyawan === 'Staf';
    const urut = ajuan.filter(a => a.mulai).slice().sort((x, y) => x.mulai < y.mulai ? -1 : 1);
    let bi = 0;
    let blokTerakhir = null;
    urut.forEach(a => {
      let tStaf = null;
      if (stafKartu && a.keterangan) {
        const m = /cuti\s*(\d\d)\s*\/\s*(\d\d)/i.exec(String(a.keterangan));
        if (m) tStaf = isiBlok.find(x => !x.b.proyeksi && x.b.awal && x.sisa > 0
          && Number(String(x.b.awal).slice(0, 4)) === 2000 + Number(m[1])) || null;
      }
      if (stafKartu && a.mulai && !tStaf) {
        const tglCek = (a.tgl_pengajuan && a.tgl_pengajuan < a.mulai) ? a.tgl_pengajuan : a.mulai;
        const matang = isiBlok.filter(x => !x.b.proyeksi && x.sisa > 0 && x.b.akhir
          && x.b.akhir <= a.mulai && (!x.b.hangus || x.b.hangus >= tglCek));
        // Aturan web (beda dari Bioku): CT masuk blok matang tertua yang sisanya CUKUP untuk seluruh
        // harinya; baru kalau tak ada yang cukup, blok matang tertua (utangnya dibawa ke blok berikut).
        // ctx.samaBioku = true memakai aturan Bioku apa adanya (hanya untuk uji pembanding).
        const hariCT = (a.type_cuti || 'CT') === 'CT' ? Number(a.jumlah_hari || 0) : 0;
        tStaf = (!ctx.samaBioku && hariCT > 0 && matang.find(x => x.sisa >= hariCT)) || matang[0] || null;
        // Sisa blok matang yang lebih tua dipindah ke blok yang dipakai (ditulis "bawa N hari"),
        // supaya sisa cuti terbaca di satu blok saja.
        if (!ctx.samaBioku && hariCT > 0 && tStaf) matang.forEach(x => {
          if (x === tStaf || isiBlok.indexOf(x) > isiBlok.indexOf(tStaf) || x.sisa <= 0) return;
          tStaf.sisa += x.sisa;
          tStaf.bawaPlus = (tStaf.bawaPlus || 0) + x.sisa;
          x.sisa = 0;
        });
      }
      if (stafKartu && blokTerakhir && (a.type_cuti || 'CT') !== 'CT') tStaf = blokTerakhir;
      while (!tStaf && bi < isiBlok.length - 1 && isiBlok[bi].sisa <= 0
             && (isiBlok[bi + 1].hak > 0 || (isiBlok[bi + 1].b.awal && isiBlok[bi + 1].b.awal <= hariIni))) {
        bi++; bawaKe(bi);
      }
      const t = tStaf || isiBlok[bi];
      const hari = Number(a.jumlah_hari || 0);
      blokTerakhir = t;
      const potongSaldo = (a.type_cuti || 'CT') === 'CT';
      if (potongSaldo) t.sisa = t.sisa - hari;
      if (stafKartu && potongSaldo && t.sisa < 0) {
        const ti = isiBlok.indexOf(t);
        if (ti >= 0 && ti + 1 < isiBlok.length) bawaKe(ti + 1);
      }
      dipakai.add(a.id);
      const ket = (a.keterangan && String(a.keterangan).trim())
               || (a.type_cuti && a.type_cuti !== 'CT' ? (ctx.tipeNama(a.type_cuti) || a.type_cuti) : '');
      t.isi.push({ no: t.isi.length + 1, mulai: a.mulai, sampai: a.sampai, hari, sisa: t.sisa, ket, status: a.status });
    });
    if (!stafKartu) for (let i = bi + 1; i < isiBlok.length; i++) bawaKe(i);

    // Baris "hangus" yang tercatat (tanpa tanggal) masuk blok yang akhirnya = tgl_matang.
    ajuan.filter(a => a.status === 'hangus').forEach(a => {
      const t = isiBlok.find(x => x.b.akhir && x.b.akhir === a.tgl_matang);
      if (!t) return;
      t.isi.push({ no: t.isi.length + 1, mulai: '', sampai: '', hari: Number(a.jumlah_hari || 0), sisa: 0, ket: a.keterangan || 'hangus', hg: true });
      t.sisa = 0;
    });

    // Staf: sisa yang tidak terpakai sampai tanggal hangus ditulis di kolom Keterangan.
    const hangusBlok = {};
    if (stafKartu) isiBlok.forEach(t => {
      const b = t.b;
      if (!b.proyeksi && b.hangus && b.hangus < hariIni && t.sisa > 0) {
        hangusBlok[b.awal] = { hari: t.sisa,
          ket: 'Hangus ' + t.sisa + ' hari — periode matang ' + tglPanjang(b.akhir) + ', hangus ' + tglPanjang(b.hangus) };
      }
    });
    isiBlok.forEach(t => {
      t.jml = Math.max(KARTU_BARIS, t.isi.length);   // baris ditambah, tidak pernah dipotong
      while (t.isi.length < t.jml) t.isi.push({ no: t.isi.length + 1, mulai: '', sampai: '', hari: '', sisa: t.sisa, ket: '' });
    });
    isiBlok.forEach(t => {
      const h = hangusBlok[t.b.awal];
      if (!h) return;
      const kosong = t.isi.find(r => !r.mulai && !r.ket);
      if (kosong) kosong.ket = h.ket;
      else t.isi.push({ no: t.isi.length + 1, mulai: '', sampai: '', hari: '', sisa: t.sisa, ket: h.ket });
      t.jml = t.isi.length;
    });
    const luar = ajuan.filter(a => !dipakai.has(a.id) && a.status !== 'hangus');
    return { blok, isiBlok, luar };
  }

  /* d = { kry, periode, ajuan, lama:{nik,masuk}|null, utuh, no, ptNama ("PT ..."), bagian, dibuat:{nama,jabatan},
         diperiksa:{nama,jabatan} } */
  function kartuHtml(d, ctx) {
    const k = d.kry || {};
    const { isiBlok, luar } = kartuSusun(k, d.periode, d.ajuan, ctx);
    const kotakTtd = (a, b2) => '<td class="ttd" rowspan="2">' + '<span class="tn1">' + a + '</span><span class="tn2">' + b2 + '</span></td>';
    const tabel = isiBlok.map(({ b, isi, jml, bawaan, bawaPlus }) => isi.map((r, i) => {
      let tr = '<tr>';
      if (i === 0) {
        tr += '<td class="per" rowspan="' + jml + '">'
            + (b.awal ? esc(tglPanjang(b.awal)) : '')
            + '<div class="sd2">s/d</div>'
            + (b.akhir ? esc(tglPanjang(b.akhir)) : '')
            + (b.proyeksi ? '<div class="pjk">belum berjalan</div>' : '')
            + (b.web ? '<div class="pjk">periode web</div>' : '')
            + (bawaan < 0 ? '<div class="pjk bw">bawa -' + Math.abs(bawaan) + ' hari</div>' : '')
            + (bawaPlus > 0 ? '<div class="pjk">bawa ' + bawaPlus + ' hari</div>' : '')
            + '</td>'
            + '<td class="hak" rowspan="' + jml + '">' + (b.hak == null || b.hak === '' ? '' : b.hak) + '</td>';
      }
      tr += '<td class="n">' + r.no + '</td>'
          + '<td class="t">' + esc(tglKartu(r.mulai)) + '</td>'
          + '<td class="sd">s/d</td>'
          + '<td class="t">' + esc(tglKartu(r.sampai)) + '</td>'
          + '<td class="a">' + ((r.mulai || r.hg) ? r.hari : '') + '</td>'
          + '<td class="a' + (Number(r.sisa) < 0 ? ' mns' : '') + '">' + (r.sisa === '' ? '' : r.sisa) + '</td>';
      if (i % 2 === 0) {
        const p = r.no, q = r.no + 1;
        tr += kotakTtd(p, q) + kotakTtd(p, q) + kotakTtd(p, q) + kotakTtd(p, q);
      }
      tr += '<td class="ket">' + esc(r.ket || '') + '</td></tr>';
      return tr;
    }).join('')).join('');

    const pt = (d.ptNama || k.perusahaan || '').toUpperCase().replace(/^PT /, 'PT. ');
    const dibuat = d.dibuat || { nama: '', jabatan: '' }, diperiksa = d.diperiksa || { nama: '', jabatan: '' };
    return '<!DOCTYPE html><html lang="id"><head><meta charset="utf-8">'
    + '<title>Kartu Cuti — ' + esc(k.nama || '') + '</title><style>'
    + '@page{size:A4 portrait;margin:8mm 7mm}'
    + '*{box-sizing:border-box}'
    + 'body{font-family:Arial,Helvetica,sans-serif;font-size:7pt;color:#000;margin:0}'
    + '.kop{text-align:center;position:relative;margin-bottom:4px}'
    + '.kop .pt{font-size:12pt;letter-spacing:.02em}'
    + '.kop .jd{font-size:10pt;text-decoration:underline;margin-top:1px}'
    + '.kode{position:absolute;right:0;top:0;border:1px solid #000;background:#eee;'
      + 'padding:3px 22px;font-size:10pt}'
    + '.id{margin:6px 0 5px}'
    + '.id div{line-height:1.3}'
    + '.id b{display:inline-block;width:32mm;font-weight:400}'
    + '.id i{font-style:normal;font-weight:700}'
    + 'table{width:100%;border-collapse:collapse;table-layout:fixed}'
    + 'th,td{border:1px solid #000;padding:0 2px;vertical-align:middle}'
    + 'th{font-size:6.5pt;text-align:center;font-weight:700;padding:1px 2px}'
    + 'td.per{text-align:center;font-weight:700;font-size:7pt;line-height:1.5}'
    + 'td.per .sd2{font-weight:700;margin:3px 0}'
    + 'td.per .pjk{font-weight:400;font-style:italic;font-size:6.5pt;color:#555;margin-top:4px}'
    + 'td.per .bw{color:#c00}'
    + 'td.hak{text-align:center;font-weight:700}'
    + 'td.n{text-align:center;width:14px;font-size:7pt}'
    + 'td.t{text-align:center;font-weight:700;height:12.5px;line-height:1.1}'
    + 'td.sd{text-align:center;width:22px}'
    + 'td.a{text-align:center;font-weight:700}'
    + 'td.a.mns{color:#c00}'
    + 'td.ket{font-size:7pt;font-weight:700}'
    + 'td.ttd{position:relative;height:25px}'
    + 'td.ttd .tn1{position:absolute;left:1px;top:0;font-size:6pt}'
    + 'td.ttd .tn2{position:absolute;right:1px;bottom:0;font-size:6pt}'
    + '.kaki{display:flex;gap:16px;margin-top:6px;align-items:flex-start}'
    + '.cat{flex:1;border:1px solid #000;padding:3px 6px;min-height:22mm}'
    + '.cat b{font-size:8pt}'
    + '.cat .grs{border-bottom:1px solid #999;height:4mm;margin-top:2mm}'
    + '.ttdk{width:78mm;display:flex;gap:10px;text-align:center;padding-top:4px}'
    + '.ttdk>div{flex:1}'
    + '.ttdk .rg{height:15mm}'
    + '.ttdk .nm{font-weight:700;text-decoration:underline;font-size:8pt}'
    + '.ttdk .jb{font-weight:700;font-size:8pt}'
    + '.cttn{margin-top:6px;font-size:7pt;color:#444;font-style:italic}'
    + '</style></head><body>'
    + '<div class="kop"><div class="kode">K - CTK</div>'
      + '<div class="pt">' + esc(pt) + '</div>'
      + '<div class="jd">KARTU CUTI KARYAWAN</div></div>'
    + '<div class="id">'
      + '<div><b>NIK</b>: <i>' + esc((d.lama && d.lama.nik) || k.nik || k.no_karyawan || '') + '</i></div>'
      + '<div><b>Nama</b>: ' + esc(k.nama || '') + '</div>'
      + '<div><b>Jabatan</b>: ' + esc(k.jabatan || '') + '</div>'
      + '<div><b>Bagian</b>: ' + esc(d.bagian || '') + '</div>'
      + (k.level_karyawan === 'Staf'
          ? '<div><b>Tanggal Masuk</b>: ' + esc(tglPanjang((d.lama && d.lama.masuk) || k.tgl_join)) + '</div>'
          : '<div><b>Tanggal Pengangkatan</b>: ' + esc(tglPanjang(k.tgl_diangkat)) + '</div>')
    + '</div>'
    + '<table><colgroup>'
      + '<col style="width:12%"><col style="width:6%"><col style="width:3%">'
      + '<col style="width:10.5%"><col style="width:3%"><col style="width:10.5%">'
      + '<col style="width:6%"><col style="width:6%">'
      + '<col style="width:7.5%"><col style="width:7.5%"><col style="width:7.5%"><col style="width:7.5%">'
      + '<col style="width:13%"></colgroup>'
    + '<thead>'
    + '<tr><th rowspan="2">PERIODE CUTI</th><th rowspan="2">JUMLAH<br>HAK CUTI</th>'
      + '<th colspan="6">REALISASI CUTI</th>'
      + '<th colspan="4">TANDA TANGAN</th><th rowspan="2">Keterangan</th></tr>'
    + '<tr><th colspan="4">TANGGAL</th><th>JUMLAH<br>HARI</th><th>SISA<br>CUTI</th>'
      + '<th>KARYAWAN</th><th>ATASAN</th><th>ASKEP</th><th>DIREKTUR</th></tr>'
    + '</thead><tbody>' + tabel + '</tbody></table>'
    + (luar.length
        ? '<div class="cttn"><b>Perhatian:</b> ' + luar.length + ' pengajuan cuti tidak masuk '
          + 'blok mana pun karena tanggal mulainya kosong atau di luar seluruh periode '
          + 'yang terdaftar (' + esc(luar.map(a => (a.mulai || 'tanpa tanggal')).join(', '))
          + '). Betulkan di Form Cuti atau tambahkan periodenya di Master Saldo Cuti.</div>'
        : '')
    + (!d.utuh
        ? '<div class="cttn">Riwayat ini diambil dari NIK ' + esc(d.no) + ' saja — '
          + 'karyawan ini belum tergabung lewat nomor KTP, jadi cuti dari PT sebelumnya '
          + '(kalau ada) belum tentu ikut. Betulkan KTP-nya di Master Karyawan.</div>'
        : '')
    + '<div class="kaki"><div class="cat"><b>Catatan HR :</b>'
      + '<div class="grs"></div><div class="grs"></div><div class="grs"></div>'
      + '<div class="grs"></div></div>'
    + '<div class="ttdk">'
      + '<div>Dibuat,<div class="rg"></div>'
        + '<div class="nm">' + esc(dibuat.nama) + '</div>'
        + '<div class="jb">' + esc(dibuat.jabatan) + '</div></div>'
      + '<div>Diperiksa,<div class="rg"></div>'
        + '<div class="nm">' + esc(diperiksa.nama) + '</div>'
        + '<div class="jb">' + esc(diperiksa.jabatan) + '</div></div>'
    + '</div></div></body></html>';
  }

  /* Kartu di bawah form (halaman baru): CSS kartu dikurung ke .kk supaya tidak bocor ke form,
     @page kartu dibuang (kertas ditentukan form). */
  function kartuSisipan(h) {
    const css = ((h.match(/<style>([\s\S]*?)<\/style>/) || [])[1] || '')
      .replace(/@page\s*\{[^}]*\}/g, '')
      .replace(/([^{}]+)\{([^{}]*)\}/g, (m, s, dk) => s.split(',').map(x => {
        x = x.trim();
        return x === '*' ? '.kk,.kk *' : x === 'body' ? '.kk' : '.kk ' + x;
      }).join(',') + '{' + dk + '}');
    const isi = (h.match(/<body>([\s\S]*)<\/body>/) || [])[1] || '';
    return '<style>' + css + '.kk{width:210mm;margin:20px auto 0;padding:8mm 7mm;background:#fff;'
      + 'box-sizing:border-box;page-break-before:always;break-before:page;'
      + 'font-family:Arial,Helvetica,sans-serif;font-size:7pt;color:#000}'
      + '@media print{.kk{margin:0 auto}}</style><div class="kk">' + isi + '</div>';
  }
  /* Form + kartu dalam satu dokumen. Kartu berhenti di pengajuan ini: pengajuan yang mulainya
     sesudah batas tidak ikut (form yang dicetak ulang memperlihatkan keadaan saat itu). */
  function formDenganKartu(nilai, kartuData, batas, ctx) {
    const form = rakitForm(nilai);
    if (!kartuData) return form;
    const d = Object.assign({}, kartuData, {
      ajuan: batas ? kartuData.ajuan.filter(a => !a.mulai || a.mulai <= batas) : kartuData.ajuan });
    return form.replace('</body>', kartuSisipan(kartuHtml(d, ctx)) + '</body>');
  }

  return { KARTU_BLOK, KARTU_BARIS, TPL_CUTI, esc, proper, tglIndo, tglKartu, tglPanjang, tambahTahun,
    pakaiSaldo, tanggalRentang, rentangTerpakai, tipeBoleh, saldoForm, cekJatah,
    formNilai, rakitForm, kartuBlok, kartuSusun, kartuHtml, kartuSisipan, formDenganKartu };
});
