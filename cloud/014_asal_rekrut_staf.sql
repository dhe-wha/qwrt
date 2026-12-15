-- =============================================================
-- 014 — Asal Rekrut per staf (untuk Form Transport Cuti)
-- Jalankan SEKALI di Supabase Dashboard → SQL Editor proyek qwrt, sesudah 013.
--
-- Asal Rekrut sering berbeda dari kabupaten alamat Bioku (form lama: Medan vs Simalungun),
-- jadi disimpan sebagai penimpa di staf_web. Kolom null = ikut kabupaten Bioku.
-- Sinkron tidak menyentuh staf_web. Hanya menyentuh skema cuti_staf. Satu blok DO = satu transaksi.
-- =============================================================
do $m014$
begin
  if not exists (select 1 from information_schema.columns
                  where table_schema = 'cuti_staf' and table_name = 'staf' and column_name = 'kabupaten') then
    raise exception 'Jalankan 013 dulu. Tidak ada yang diubah.';
  end if;
  if exists (select 1 from information_schema.columns
              where table_schema = 'cuti_staf' and table_name = 'staf_web' and column_name = 'asal_rekrut') then
    raise exception '014 sudah pernah dijalankan (staf_web.asal_rekrut sudah ada). Tidak ada yang diubah.';
  end if;

  alter table cuti_staf.staf_web add column asal_rekrut text;
end
$m014$;

-- SQL Editor tidak menampilkan NOTICE; baris ini hanya tercapai bila blok di atas berhasil.
select '014 OK' as hasil,
  exists (select 1 from information_schema.columns
           where table_schema = 'cuti_staf' and table_name = 'staf_web' and column_name = 'asal_rekrut') as kolom_ada;
