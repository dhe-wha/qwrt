/* Form Permohonan Tunjangan Perjalanan Cuti Tahunan (F-TPCT), dari template Word HRGA.
   Kop, kertas & margin ikut rangka baku (kop-surat.js); PT = perusahaan staf terdaftar.
   nilaiTransport() mengumpulkan isian dari data web; htmlTransport() menggambar halaman A4.
   Dipakai index.html (window.SuratTransport) dan uji Node (require). */
(function (akar, buat) {
  if (typeof module === 'object' && module.exports) module.exports = buat(require('./kop-surat.js'), require('./cuti-logika.js'));
  else akar.SuratTransport = buat(akar.KopSurat, akar.CutiLogika);
})(typeof self !== 'undefined' ? self : this, function (Kop, L) {
  'use strict';

  const BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
  // kota di baris tanggal surat, per PT (kecamatan lokasi kantor di kop)
  const KOTA = { BJA: 'Popayato', BTL: 'Popayato Timur', IGL: 'Lemito' };
  const MIN_ANAK = 3;   // baris anak di tabel keluarga, seperti template (1 istri/suami + 3 anak)

  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const urai = iso => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || '')); return m ? [+m[1], +m[2], +m[3]] : null; };

  /** '2023-12-11' → '11 Desember 2023'; kosong → '' */
  function tglPanjang(iso) {
    const t = urai(iso);
    return t ? `${t[2]} ${BULAN[t[1] - 1]} ${t[0]}` : '';
  }
  /** Usia pada tanggal `pada`: '26 Thn'; di bawah setahun '8 Bln' (dasar hitungan anak < 2 tahun). */
  function usia(lahir, pada) {
    const a = urai(lahir), b = urai(pada);
    if (!a || !b) return '';
    let bln = (b[0] - a[0]) * 12 + (b[1] - a[1]) - (b[2] < a[2] ? 1 : 0);
    if (bln < 0) return '';
    return bln < 12 ? `${bln} Bln` : `${Math.floor(bln / 12)} Thn`;
  }

  /** Anak berusia 21 tahun ke atas pada tanggal surat dicoret (tidak ditanggung),
   *  kecuali ditandai masih kuliah/sekolah sampai usia 25 tahun. */
  function anakDicoret(k, pada) {
    if (String(k.hubungan || '').trim().toLowerCase() !== 'anak' || !k.nama) return false;
    const a = urai(k.tgl_lahir), b = urai(pada);
    if (!a || !b) return false;
    const th = Math.floor(((b[0] - a[0]) * 12 + (b[1] - a[1]) - (b[2] < a[2] ? 1 : 0)) / 12);
    return th >= 21 && !(k.kuliah && th <= 25);
  }

  /** Baris tabel keluarga: istri/suami dulu, lalu anak (urut lahir), minimal 3 baris anak. */
  function barisKeluarga(keluarga, jkStaf) {
    const kel = keluarga || [];
    const pasangan = kel.filter(k => k.hubungan === 'Istri' || k.hubungan === 'Suami');
    const anak = kel.filter(k => k.hubungan === 'Anak')
      .sort((a, b) => String(a.tgl_lahir || '9999').localeCompare(String(b.tgl_lahir || '9999')));
    const rows = pasangan.length ? pasangan.map(k => ({ ...k }))
      : [{ hubungan: jkStaf === 'Perempuan' ? 'Suami' : 'Istri' }];
    const nPasangan = rows.length;
    anak.forEach(k => rows.push({ ...k }));
    while (rows.length - nPasangan < MIN_ANAK) rows.push({ hubungan: 'Anak' });
    return rows;
  }

  /** Status keluarga dari data keluarga (status_pajak Bioku kosong untuk hampir semua staf):
   *  ada istri/suami = K, tidak ada = TK, ditambah jumlah anak paling banyak 3 (format form lama: K1, K3, TK tanpa anak, TK1). */
  function statusDariKeluarga(keluarga) {
    const kel = (keluarga || []).filter(k => k && String(k.nama || '').trim());
    const hub = k => String(k.hubungan || '').trim().toLowerCase();
    const kawin = kel.some(k => hub(k) === 'istri' || hub(k) === 'suami');
    const n = Math.min(3, kel.filter(k => hub(k) === 'anak').length);
    return kawin ? 'K' + n : (n ? 'TK' + n : 'TK');
  }

  /** Isian form dari data web.
      dok: baris dokumen_staf; staf: baris staf (sudah ditimpa staf_web); keluarga: hasil gabungKeluarga;
      ttd: { atasan: {nama, jabatan}, direktur, hrga, hrHead } — nama & jabatan penanda tangan. */
  function nilaiTransport({ dok, staf, keluarga, ttd = {} }) {
    const s = staf || {}, d = dok || {};
    const tanggal = d.tanggal_surat || d.tgl_dibuat || '';
    const pt = String(s.perusahaan || '').toUpperCase();
    return {
      pt, kota: KOTA[pt] || KOTA.BJA,
      nomor: d.nomor_surat || '', tanggal: tglPanjang(tanggal),
      nama: s.nama || '', bagian: s.departemen || s.bagian_nama || '', jabatan: s.jabatan || '',
      statusKeluarga: s.status_keluarga || L.statusKeluargaPajak(s.status_pajak) || statusDariKeluarga(keluarga), tglMasuk: tglPanjang(s.tgl_join),
      asalRekrut: d.asal_rekrut || s.asal_rekrut || s.kabupaten || '',
      jatuhTempo: tglPanjang(L.jatuhTempoDokumen(s.tgl_join, tanggal)),
      keluarga: barisKeluarga(keluarga, s.jk).map(k => ({ status: k.hubungan || '', nama: k.nama || '',
        lahir: tglPanjang(k.tgl_lahir), usia: k.nama ? usia(k.tgl_lahir, tanggal) : '', coret: anakDicoret(k, tanggal) })),
      ttd: {
        karyawan: { nama: s.nama || '', jabatan: 'Karyawan' },
        atasan: { nama: ttd.atasan?.nama || '', jabatan: ttd.atasan?.jabatan || 'Atasan' },
        direktur: { nama: ttd.direktur?.nama || '', jabatan: ttd.direktur?.jabatan || 'Direktur' },
        hrga: { nama: ttd.hrga?.nama || '', jabatan: ttd.hrga?.jabatan || 'Askep HRGA' },
        hrHead: { nama: ttd.hrHead?.nama || '', jabatan: ttd.hrHead?.jabatan || 'HR Dept Head' },
      },
    };
  }

  // isian kosong tampil kuning di pratinjau (tidak ikut tercetak); boleh = boleh kosong (diisi tangan)
  const isi = (v, boleh) => (v ? esc(v) : boleh ? '' : '<span class="kosong">&nbsp;belum ada&nbsp;</span>');

  const CSS = `
    .tp-judul { text-align: center; font-weight: 700; font-size: 13pt; line-height: 1.25; }
    .tp-nomor { text-align: center; margin: 0.5mm 0 3mm; }
    .tp-id { border-collapse: collapse; margin-bottom: 3mm; }
    .tp-id td { vertical-align: top; padding: 0.15mm 0; line-height: 1.32; }
    .tp-id td.lbl { width: 37mm; }
    .tp-id td.sep { width: 3mm; }
    .tp-tbl { width: 100%; border-collapse: collapse; }
    .tp-tbl th, .tp-tbl td { border: 0.6pt solid #000; padding: 0.4mm 1.5mm; line-height: 1.25; }
    .tp-tbl th { font-weight: 700; text-align: center; }
    .tp-kel td.c { text-align: center; }
    .tp-kel .coret { text-decoration: line-through; }
    .tp-tempat { margin: 3mm 0 1mm; }
    .tp-ttd { border-collapse: collapse; table-layout: fixed; }
    .tp-ttd th, .tp-ttd td { border: 0.6pt solid #000; text-align: center; font-weight: 700; padding: 0.3mm 1mm; line-height: 1.25; }
    .tp-ttd th { background: #bfbfbf; }
    .tp-ttd td.ruang { height: 15mm; vertical-align: bottom; border-bottom: none; }
    .tp-ttd tr.jab td { border-top: 0.6pt solid #000; }
    .tp-potong { border-top: 1.2pt dotted #000; margin: 3mm 0 2.5mm; }
    .tp-ho { font-weight: 700; font-style: italic; text-decoration: underline; margin-bottom: 2.5mm; }
    .tp-hit { border-collapse: collapse; margin-bottom: 4mm; }
    .tp-hit td { padding: 0.1mm 0; line-height: 1.32; white-space: nowrap; vertical-align: top; }
    .tp-hit td.lbl { width: 37mm; }
    .tp-hit td.lbl2 { width: 55mm; }
    .tp-hit td.total { text-align: right; font-weight: 700; padding-right: 3mm; }
    .tp-hit .gb { text-decoration: underline; }
    @media print { .tp-ttd th { -webkit-print-color-adjust: exact; print-color-adjust: exact; } }`;

  function htmlTransport(n) {
    const kotak = (kolom, lebar) => `<table class="tp-ttd" style="width:${(kolom.length * lebar).toFixed(1)}mm">
      <tr>${kolom.map(k => `<th>${esc(k.judul)}</th>`).join('')}</tr>
      <tr>${kolom.map(k => `<td class="ruang">${isi(k.nama)}</td>`).join('')}</tr>
      <tr class="jab">${kolom.map(k => `<td>${esc(k.jabatan)}</td>`).join('')}</tr></table>`;
    const t = n.ttd, titik = '……………………………………………';
    const badan = `
    <div class="tp-judul">FORM PERMOHONAN<br>TUNJANGAN PERJALANAN CUTI TAHUNAN</div>
    <div class="tp-nomor">No : ${isi(n.nomor)}</div>
    <table class="tp-id">
      ${[['Nama', n.nama], ['Bagian', n.bagian], ['Jabatan', n.jabatan], ['Status Keluarga', n.statusKeluarga],
        ['Tanggal Masuk', n.tglMasuk], ['Asal Rekrut', n.asalRekrut], ['Jatuh Tempo Cuti', n.jatuhTempo],
        ['Pelaksanaan Cuti', '', true], ['Susunan keluarga', '', true]]
        .map(([l, v, boleh]) => `<tr><td class="lbl">${l}</td><td class="sep">:</td><td>${isi(v, boleh)}</td></tr>`).join('')}
    </table>
    <table class="tp-tbl tp-kel">
      <tr><th style="width:9mm">No</th><th style="width:24mm">Status<br>Keluarga</th><th>Nama</th><th style="width:38mm">Tanggal Lahir</th><th style="width:18mm">Usia</th></tr>
      ${n.keluarga.map((k, i) => `<tr><td>${i + 1}.</td><td class="c">${esc(k.status)}</td><td${k.coret ? ' class="coret"' : ''}>${esc(k.nama)}</td>
        <td class="c${k.coret ? ' coret' : ''}">${esc(k.lahir)}</td><td class="c">${esc(k.usia)}</td></tr>`).join('')}
    </table>
    <div class="tp-tempat">${esc(n.kota)}, ${isi(n.tanggal)}</div>
    ${kotak([{ judul: 'Diajukan', ...t.karyawan }, { judul: 'Diperiksa', ...t.atasan }, { judul: 'Disetujui', ...t.direktur }], 53.3)}
    <div class="tp-potong"></div>
    <div class="tp-ho">Persetujuan Head Office</div>
    <table class="tp-hit">
      <tr><td class="lbl">Diterima tanggal</td><td>: ${titik}</td></tr>
      <tr><td class="lbl">Disetujui tanggal</td><td>: ${titik}</td></tr>
      <tr><td colspan="2">Perhitungan Tunjangan Perjalanan Cuti Tahunan</td></tr>
      <tr><td class="lbl2">&nbsp;- Dewasa dan anak ≥ 2 Tahun</td><td>= (……x Rp………………………) = Rp. …………...</td></tr>
      <tr><td class="lbl2">&nbsp;- Anak &lt; 2 Tahun</td><td>= (……x 10% x Rp……………..) = <span class="gb">Rp…………….</span></td></tr>
      <tr><td class="total" colspan="2">Total&nbsp;&nbsp;&nbsp;&nbsp;= Rp…………….</td></tr>
    </table>
    ${kotak([{ judul: 'Diperiksa', ...t.hrga }, { judul: 'Disetujui', ...t.hrHead }], 58)}`;
    return Kop.suratA4({ kodePt: n.pt, judul: `${n.nomor || 'F-TPCT'} - Permohonan Transport Cuti - ${n.nama}`, isi: badan, css: CSS });
  }

  return { KOTA, tglPanjang, usia, anakDicoret, barisKeluarga, statusDariKeluarga, nilaiTransport, htmlTransport };
});
