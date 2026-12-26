-- =============================================================
-- 018 — Tanggal pengangkatan staf bisa diubah di web (Edit Data Staf) dan diisi saat Tambah staf
-- Jalankan SEKALI di Supabase Dashboard → SQL Editor proyek qwrt, sesudah 017.
--
-- Staf promosi dari Non Staf: tanggal pengangkatan bisa berbeda dengan tanggal masuk.
-- staf_web.tgl_diangkat = penimpa staf.tgl_diangkat Bioku (null = ikut Bioku). Sinkron tidak menyentuh staf_web.
-- Hanya menyentuh skema cuti_staf. Satu blok DO = satu transaksi.
-- =============================================================
do $m018$
begin
  if not exists (select 1 from information_schema.columns
                  where table_schema = 'cuti_staf' and table_name = 'staf' and column_name = 'ditambah_pada') then
    raise exception 'Jalankan 017 dulu. Tidak ada yang diubah.';
  end if;
  if exists (select 1 from information_schema.columns
              where table_schema = 'cuti_staf' and table_name = 'staf_web' and column_name = 'tgl_diangkat') then
    raise exception '018 sudah pernah dijalankan (staf_web.tgl_diangkat sudah ada). Tidak ada yang diubah.';
  end if;

  alter table cuti_staf.staf_web add column tgl_diangkat date;
  grant insert (tgl_diangkat) on cuti_staf.staf to authenticated;
end
$m018$;

-- SQL Editor tidak menampilkan NOTICE; baris ini hanya tercapai bila blok di atas berhasil.
select '018 OK' as hasil,
  exists (select 1 from information_schema.columns
           where table_schema = 'cuti_staf' and table_name = 'staf_web' and column_name = 'tgl_diangkat') as kolom_ada;
