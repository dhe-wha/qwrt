-- =============================================================
-- 016 — tanda "masih kuliah/sekolah" untuk anak di data keluarga (Form Transport Cuti)
-- Jalankan SEKALI di Supabase Dashboard → SQL Editor proyek qwrt, sesudah 015.
--
-- Anak berusia 21 tahun ke atas dicoret di form (tidak ditanggung), kecuali masih kuliah/sekolah
-- sampai usia 25 tahun. Tanda disimpan di keluarga_web (penimpa baris Bioku atau anggota tambahan web).
-- Sinkron tidak menyentuh keluarga_web. Hanya menyentuh skema cuti_staf. Satu blok DO = satu transaksi.
-- =============================================================
do $m016$
begin
  if not exists (select 1 from information_schema.columns
                  where table_schema = 'cuti_staf' and table_name = 'staf_web' and column_name = 'status_keluarga') then
    raise exception 'Jalankan 015 dulu. Tidak ada yang diubah.';
  end if;
  if exists (select 1 from information_schema.columns
              where table_schema = 'cuti_staf' and table_name = 'keluarga_web' and column_name = 'kuliah') then
    raise exception '016 sudah pernah dijalankan (keluarga_web.kuliah sudah ada). Tidak ada yang diubah.';
  end if;

  alter table cuti_staf.keluarga_web add column kuliah boolean;
end
$m016$;

-- SQL Editor tidak menampilkan NOTICE; baris ini hanya tercapai bila blok di atas berhasil.
select '016 OK' as hasil,
  exists (select 1 from information_schema.columns
           where table_schema = 'cuti_staf' and table_name = 'keluarga_web' and column_name = 'kuliah') as kolom_ada;
