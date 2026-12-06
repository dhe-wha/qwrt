/* Logika murni web cuti staf. Dipakai index.html (window.CutiLogika) dan uji Node (require). */
(function (akar, buat) {
  if (typeof module === 'object' && module.exports) module.exports = buat();
  else akar.CutiLogika = buat();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // Harus sama persis dengan check type_cuti di cloud/001_skema_cuti_staf.sql
  const TIPE_CUTI = ['Tahunan', 'Melahirkan', 'Menikah', 'Duka', 'Lainnya'];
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

  function periksaPengajuan({ type_cuti, mulai, sampai, sisa }) {
    if (!TIPE_CUTI.includes(type_cuti)) return { ok: false, jumlah_hari: null, pesan: 'Pilih tipe cuti.' };
    const jumlah = hitungHari(mulai, sampai);
    if (jumlah === null) {
      return { ok: false, jumlah_hari: null, pesan: 'Isi tanggal mulai dan sampai; sampai tidak boleh sebelum mulai.' };
    }
    const s = Number.isFinite(sisa) ? sisa : 0;
    if (type_cuti === 'Tahunan' && jumlah > s) {
      return { ok: false, jumlah_hari: jumlah, pesan: `Cuti ${jumlah} hari melebihi sisa saldo ${s} hari.` };
    }
    return { ok: true, jumlah_hari: jumlah, pesan: '' };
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
      web: baris pengajuan_cuti (dengan staf{nama,nik}); bioku: baris riwayat_bioku;
      staf: Map no_karyawan → {nama, nik}. Urut tanggal mulai terbaru; tanpa tanggal di akhir. */
  function gabungPengajuan(web, bioku, staf) {
    const baris = [];
    for (const c of web || []) {
      baris.push({ sumber: 'web', id: c.id, no_karyawan: c.no_karyawan,
        nama: c.staf?.nama || staf?.get(c.no_karyawan)?.nama || c.no_karyawan,
        nik: c.staf?.nik ?? staf?.get(c.no_karyawan)?.nik ?? null,
        tgl_pengajuan: c.tgl_pengajuan, tipe: c.type_cuti, mulai: c.mulai, sampai: c.sampai,
        jumlah_hari: c.jumlah_hari, keterangan: c.keterangan, delegasi: c.delegasi, status: c.status,
        statusLabel: LABEL_STATUS[c.status] || c.status, batal: c.status === 'batal', bisaBatal: c.status === 'aktif' });
    }
    for (const b of bioku || []) {
      const s = staf?.get(b.no_karyawan);
      baris.push({ sumber: 'bioku', id: b.id, no_karyawan: b.no_karyawan, nama: s?.nama || b.no_karyawan, nik: s?.nik ?? null,
        tgl_pengajuan: b.tgl_pengajuan, tipe: b.nama_tipe || b.kode_tipe, mulai: b.mulai, sampai: b.sampai,
        jumlah_hari: b.jumlah_hari, keterangan: b.keterangan, delegasi: b.delegasi, status: b.status,
        statusLabel: LABEL_STATUS[b.status] || b.status || '-', batal: b.status === 'batal', bisaBatal: false });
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

  return { TIPE_CUTI, hitungHari, saringStaf, periksaPengajuan, formatTanggal, ambilSemua, gabungPengajuan, saringDaftar };
});
