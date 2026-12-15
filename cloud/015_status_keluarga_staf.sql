-- =============================================================
-- 015 — Status Keluarga per staf (untuk Form Transport Cuti)
-- Jalankan SEKALI di Supabase Dashboard → SQL Editor proyek qwrt, sesudah 014.
--
-- Penimpa status_pajak Bioku (format form: K0–K3, TK, TK1–TK3) di staf_web.
-- Kolom null = status pajak Bioku, atau dihitung dari data keluarga.
-- Sinkron tidak menyentuh staf_web. Hanya menyentuh skema cuti_staf. Satu blok DO = satu transaksi.
-- =============================================================
do $m015$
begin
  if not exists (select 1 from information_schema.columns
                  where table_schema = 'cuti_staf' and table_name = 'staf_web' and column_name = 'asal_rekrut') then
    raise exception 'Jalankan 014 dulu. Tidak ada yang diubah.';
  end if;
  if exists (select 1 from information_schema.columns
              where table_schema = 'cuti_staf' and table_name = 'staf_web' and column_name = 'status_keluarga') then
    raise exception '015 sudah pernah dijalankan (staf_web.status_keluarga sudah ada). Tidak ada yang diubah.';
  end if;

  alter table cuti_staf.staf_web add column status_keluarga text;
end
$m015$;

-- SQL Editor tidak menampilkan NOTICE; baris ini hanya tercapai bila blok di atas berhasil.
select '015 OK' as hasil,
  exists (select 1 from information_schema.columns
           where table_schema = 'cuti_staf' and table_name = 'staf_web' and column_name = 'status_keluarga') as kolom_ada;
