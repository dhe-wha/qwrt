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

  return { TIPE_CUTI, hitungHari, saringStaf, periksaPengajuan, formatTanggal, ambilSemua };
});
