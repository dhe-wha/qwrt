/* Logika murni web cuti staf. Dipakai index.html (window.CutiLogika) dan uji Node (require). */
(function (akar, buat) {
  if (typeof module === 'object' && module.exports) module.exports = buat();
  else akar.CutiLogika = buat();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const BULAN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  const HARI_MS = 86400000;

  // 'YYYY-MM-DD' → milidetik UTC; tanpa Date(string) supaya tidak bergeser zona waktu
  function keUtc(iso) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ''));
    if (!m) return null;
    const t = Date.UTC(+m[1], +m[2] - 1, +m[3]);
    const d = new Date(t);
    if (d.getUTCMonth() !== +m[2] - 1 || d.getUTCDate() !== +m[3]) return null;
    return t;
  }

  /** Jumlah hari kalender, mulai dan sampai ikut dihitung. null bila tidak valid. */
  function hitungHari(mulai, sampai) {
    const a = keUtc(mulai), b = keUtc(sampai);
    if (a === null || b === null || b < a) return null;
    return Math.round((b - a) / HARI_MS) + 1;
  }

  function saringStaf(daftar, kata) {
    const k = String(kata || '').trim().toLowerCase();
    if (!k) return daftar.slice();
    return daftar.filter(s =>
      [s.nama, s.no_karyawan, s.nik].some(v => v != null && String(v).toLowerCase().includes(k)));
  }

  function formatTanggal(iso) {
    const t = keUtc(String(iso || '').slice(0, 10));
    if (t === null) return '-';
    const d = new Date(t);
    return `${String(d.getUTCDate()).padStart(2, '0')} ${BULAN[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
  }


  /** Ambil semua baris lewat halaman berukuran `ukuran`. PostgREST memotong diam-diam di
      max-rows (Supabase: 1000), jadi satu permintaan saja bisa kehilangan baris.
      ambilHalaman(dari, sampai) → Promise<{data, error}>, indeks inklusif. */
  async function ambilSemua(ambilHalaman, ukuran = 1000) {
    const semua = [];
    for (let dari = 0; ; dari += ukuran) {
      const { data, error } = await ambilHalaman(dari, dari + ukuran - 1);
      if (error) return { data: null, error };
      semua.push(...data);
      if (data.length < ukuran) return { data: semua, error: null };
    }
  }


  const LABEL_STATUS = { aktif: 'Aktif', batal: 'Batal', riwayat: 'Riwayat', draft: 'Draft', dicetak: 'Dicetak',
    ditandatangani: 'Ditandatangani', hangus: 'Hangus' };

  /** Satukan pengajuan web dan riwayat Bioku jadi satu daftar berbentuk sama.
      web: baris pengajuan_cuti (kode tipe Bioku, status draft/dicetak/batal); bioku: baris riwayat_bioku;
      staf: Map no_karyawan → {nama, nik}; tipeNama(kode) → nama tipe dari master.
      Urut tanggal mulai terbaru; tanpa tanggal di akhir. Hanya pengajuan web yang belum batal bisa
      diedit/dibatalkan; riwayat Bioku baca saja. */
  function gabungPengajuan(web, bioku, staf, tipeNama) {
    const nama = k => (tipeNama && tipeNama(k)) || k;
    const baris = [];
    for (const c of web || []) {
      baris.push({ sumber: 'web', id: c.id, no_karyawan: c.no_karyawan,
        nama: c.staf?.nama || staf?.get(c.no_karyawan)?.nama || c.no_karyawan,
        nik: c.staf?.nik ?? staf?.get(c.no_karyawan)?.nik ?? null,
        tgl_pengajuan: c.tgl_pengajuan, tipe: nama(c.type_cuti), kode_tipe: c.type_cuti, mulai: c.mulai, sampai: c.sampai,
        jumlah_hari: c.jumlah_hari, keterangan: c.keterangan, delegasi: c.delegasi, status: c.status,
        statusLabel: LABEL_STATUS[c.status] || c.status, batal: c.status === 'batal',
        bisaBatal: c.status !== 'batal', bisaEdit: c.status !== 'batal' });
    }
    for (const b of bioku || []) {
      const s = staf?.get(b.no_karyawan);
      baris.push({ sumber: 'bioku', id: b.id, no_karyawan: b.no_karyawan, nama: s?.nama || b.no_karyawan, nik: s?.nik ?? null,
        tgl_pengajuan: b.tgl_pengajuan, tipe: b.nama_tipe || b.kode_tipe, kode_tipe: b.kode_tipe, mulai: b.mulai, sampai: b.sampai,
        jumlah_hari: b.jumlah_hari, keterangan: b.keterangan, delegasi: b.delegasi, status: b.status,
        statusLabel: LABEL_STATUS[b.status] || b.status || '-', batal: b.status === 'batal', bisaBatal: false, bisaEdit: false });
    }
    return baris.sort((a, b) => (b.mulai || '').localeCompare(a.mulai || '') || (b.tgl_pengajuan || '').localeCompare(a.tgl_pengajuan || ''));
  }

  /** Saring daftar gabungan. tahun dari mulai (atau tgl_pengajuan bila mulai kosong);
      status 'aktif' = semua yang tidak batal; sumber 'web' | 'bioku' | ''. */
  function saringDaftar(baris, { tahun = '', status = '', cari = '', sumber = '' } = {}) {
    return baris.filter(r =>
      (!tahun || String(r.mulai || r.tgl_pengajuan || '').startsWith(tahun)) &&
      (!status || (status === 'batal' ? r.batal : !r.batal)) &&
      (!sumber || r.sumber === sumber) &&
      saringStaf([r], cari).length > 0);
  }


  /* ---------- penimpa data staf dari web (tabel staf_web) ----------
     Kolom yang bisa diubah di web; nilai null = ikut Bioku. Sinkron tidak menyentuh penimpa. */
  const KOLOM_WEB = ['status', 'jabatan', 'departemen', 'atasan_1_nama', 'atasan_2_nama', 'tgl_join',
    'no_bpjs_tk', 'no_bpjs_kes', 'no_inhealth'];
  function terapkanStafWeb(staf, penimpa) {
    const peta = new Map((penimpa || []).map(p => [p.no_karyawan, p]));
    return (staf || []).map(s => {
      const p = peta.get(s.no_karyawan);
      const r = { ...s, _web: [], _asli: {} };
      if (p) for (const k of KOLOM_WEB) {
        if (p[k] != null && p[k] !== '') { r._asli[k] = s[k] ?? null; r[k] = p[k]; r._web.push(k); }
      }
      return r;
    });
  }
  // Baris staf_web dari isian form: hanya nilai yang BERBEDA dari Bioku yang disimpan.
  function penimpaDari(asli, isian) {
    const row = { no_karyawan: asli.no_karyawan };
    let kosong = true;
    for (const k of KOLOM_WEB) {
      const v = String(isian[k] ?? '').trim();
      row[k] = v && v !== String(asli[k] ?? '') ? v : null;
      if (row[k] != null) kosong = false;
    }
    return { row, kosong };
  }


  /* ---------- Monitoring Dokumen (dokumen_staf) ----------
     Status tidak disimpan: Dibuat sampai tanggal kirim/ajukan terisi, lalu Dikirim (F-TPCT) / Diajukan. */
  const JENIS_DOK = {
    'F-TPCT': { nama: 'Transport Cuti', kirim: 'Dikirim' },
    'F-KCPK': { nama: 'Kompensasi Cuti Panjang', kirim: 'Diajukan' },
    'F-TSRS': { nama: 'Sewa Rumah', kirim: 'Diajukan' },
  };
  const statusDokumen = d => (d.tgl_kirim ? (JENIS_DOK[d.jenis]?.kirim || 'Dikirim') : 'Dibuat');
  function saringDokumen(dok, { jenis = '', tahun = '', status = '', cari = '' } = {}, staf) {
    const k = String(cari || '').trim().toLowerCase();
    return (dok || []).filter(d => {
      if (jenis && d.jenis !== jenis) return false;
      if (tahun && !String(d.tanggal_surat || d.tgl_dibuat || '').startsWith(tahun)) return false;
      if (status && statusDokumen(d) !== status) return false;
      if (!k) return true;
      const s = staf?.get(d.no_karyawan) || {};
      return [s.nama, s.nik, d.no_karyawan, d.nomor_surat, d.keterangan].some(v => v != null && String(v).toLowerCase().includes(k));
    });
  }

  /* ---------- Jatuh tempo Transport Cuti (F-TPCT) ----------
     Hak transport cuti jatuh pada setiap ulang tahun masa kerja (tgl_join + n tahun, n >= 1) dan diajukan
     mulai 30 hari sebelumnya. Satu dokumen F-TPCT menutup ulang tahun ke-n bila tanggalnya jatuh di
     [ultah ke-n − 90 hari, ultah ke-(n+1) − 90 hari): jendela tidak tumpang tindih, sesuai data Glide
     (pengajuan paling awal 64 hari sebelum, paling telat 196 hari sesudah). Ulang tahun yang belum
     tertutup tampil "lewat" sampai jendelanya habis; sesudah itu hangus dan hanya dicatat di `hangus`.
     Tanggal dokumen = tanggal surat, atau tanggal dikirim/dibuat bila kosong. */
  const BUKA_HARI = 30, AWAL_HARI = 90;
  const keUTC = s => { const [y, m, d] = String(s).slice(0, 10).split('-').map(Number); return Date.UTC(y, m - 1, d); };
  const keTeks = t => new Date(t).toISOString().slice(0, 10);
  const tambahHari = (s, n) => keTeks(keUTC(s) + n * 864e5);
  const selisihHari = (a, b) => Math.round((keUTC(a) - keUTC(b)) / 864e5);
  function ulangTahun(join, n) {           // 29 Feb → 28 Feb di tahun bukan kabisat
    const [y, m, d] = String(join).slice(0, 10).split('-').map(Number);
    const akhir = new Date(Date.UTC(y + n, m, 0)).getUTCDate();
    return `${y + n}-${String(m).padStart(2, '0')}-${String(Math.min(d, akhir)).padStart(2, '0')}`;
  }
  const tglDok = d => d.tanggal_surat || d.tgl_kirim || d.tgl_dibuat || null;
  function jatuhTempoTransport(staf, dok, hari) {
    const perStaf = new Map();
    for (const d of dok || []) {
      if (d.jenis !== 'F-TPCT' || !tglDok(d)) continue;
      if (!perStaf.has(d.no_karyawan)) perStaf.set(d.no_karyawan, []);
      perStaf.get(d.no_karyawan).push(d);
    }
    return (staf || []).filter(s => s.status === 'Aktif').map(s => {
      const r = { no_karyawan: s.no_karyawan, tgl_join: s.tgl_join || null };
      if (!s.tgl_join) return { ...r, status: 'tanpa' };
      const milik = (perStaf.get(s.no_karyawan) || []).slice().sort((a, b) => tglDok(b).localeCompare(tglDok(a)));
      const awal = n => tambahHari(ulangTahun(s.tgl_join, n), -AWAL_HARI);
      const menutup = n => (n < 1 ? null : milik.find(d => tglDok(d) >= awal(n) && tglDok(d) < awal(n + 1)) || null);
      let n = 1;
      while (ulangTahun(s.tgl_join, n) < hari) n++;
      const ultah = ulangTahun(s.tgl_join, n), mulai = tambahHari(ultah, -BUKA_HARI);
      const dasar = { ...r, ke: n, ultah, mulai, sisa: selisihHari(ultah, hari), terakhir: milik[0] || null,
        hangus: n > 1 && hari >= awal(n) && !menutup(n - 1) ? n - 1 : null };
      const dNext = menutup(n);
      if (dNext) return { ...dasar, status: 'sudah', dok: dNext };
      if (n > 1 && hari < awal(n) && !menutup(n - 1)) {
        const lalu = ulangTahun(s.tgl_join, n - 1);
        return { ...dasar, status: 'lewat', ke: n - 1, ultah: lalu, mulai: tambahHari(lalu, -BUKA_HARI), sisa: selisihHari(lalu, hari),
          batas: tambahHari(awal(n), -1) };
      }
      if (hari >= mulai) return { ...dasar, status: 'ajukan' };
      return { ...dasar, status: 'nanti', dok: menutup(n - 1) };
    });
  }

  /* ---------- Hak dokumen per staf (hak_dokumen) ----------
     Tanpa baris = semua dicentang. Baris disimpan hanya bila ada yang tidak dicentang. */
  const HAK_DOK = [['tr_ct', 'Tr_CT', 'Transport Cuti'], ['ct_5thn', 'CT_5Thn', 'Kompensasi Cuti 5 Tahun'], ['sewa', 'Sewa', 'Sewa Rumah']];
  function hakDokumen(peta, no) {
    const r = peta && peta.get ? peta.get(no) : null;
    return Object.fromEntries(HAK_DOK.map(([k]) => [k, !r || r[k] !== false]));
  }
  function barisHak(no, hak) {             // → null bila semua dicentang (hapus baris)
    const row = { no_karyawan: no };
    HAK_DOK.forEach(([k]) => { row[k] = hak[k] !== false; });
    return HAK_DOK.every(([k]) => row[k]) ? null : row;
  }

  /* ---------- keluarga staf: Bioku (keluarga_bioku) + perubahan web (keluarga_web) ----------
     Baris web dengan bioku_id menimpa baris Bioku itu (hapus = disembunyikan); tanpa bioku_id = ditambah di web.
     Hasil per baris: _sumber 'bioku' | 'ubah' | 'baru', _bioku_id, _web_id. */
  const KOLOM_KEL = ['hubungan', 'nama', 'jk', 'tgl_lahir', 'no_bpjs_kes', 'no_inhealth'];
  const URUT_HUB = { Suami: 1, Istri: 1, Anak: 2 };
  function gabungKeluarga(bioku, web) {
    const penimpa = new Map((web || []).filter(w => w.bioku_id != null).map(w => [Number(w.bioku_id), w]));
    const hasil = [];
    for (const b of bioku || []) {
      const w = penimpa.get(Number(b.id));
      if (w && w.hapus) continue;
      hasil.push(w ? { ...b, ...pilih(w), _sumber: 'ubah', _bioku_id: b.id, _web_id: w.id, _asli: b }
                   : { ...b, _sumber: 'bioku', _bioku_id: b.id, _web_id: null });
    }
    for (const w of web || []) {
      if (w.bioku_id == null && !w.hapus) hasil.push({ ...w, _sumber: 'baru', _bioku_id: null, _web_id: w.id });
    }
    const kunci = r => [URUT_HUB[r.hubungan] ?? 3, r.tgl_lahir || '9999', r.nama || ''];
    return hasil.sort((a, b) => { const x = kunci(a), y = kunci(b);
      return x[0] - y[0] || String(x[1]).localeCompare(String(y[1])) || String(x[2]).localeCompare(String(y[2])); });
  }
  function pilih(r) { return Object.fromEntries(KOLOM_KEL.map(k => [k, r[k] ?? null])); }
  // Baris keluarga_web dari isian form. Mengubah baris Bioku menjadi sama persis = null (hapus penimpa, ikut Bioku).
  function barisKeluargaWeb(no, isian, asliBioku) {
    const row = { no_karyawan: no, bioku_id: asliBioku ? asliBioku.id : null, hapus: false };
    for (const k of KOLOM_KEL) { const v = String(isian[k] ?? '').trim(); row[k] = v || null; }
    if (!row.nama) return { galat: 'Nama wajib diisi.' };
    if (asliBioku && KOLOM_KEL.every(k => (row[k] ?? '') === String(asliBioku[k] ?? ''))) return { row: null };
    return { row };
  }

  return { hitungHari, saringStaf, formatTanggal, ambilSemua, gabungPengajuan, saringDaftar, KOLOM_WEB, terapkanStafWeb, penimpaDari,
    JENIS_DOK, statusDokumen, saringDokumen, ulangTahun, jatuhTempoTransport, HAK_DOK, hakDokumen, barisHak, KOLOM_KEL, gabungKeluarga, barisKeluargaWeb };
});
