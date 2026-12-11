-- =============================================================
-- 011 — No BPJS TK, BPJS Kesehatan, Mandiri Inhealth bisa diubah di web
-- Jalankan SEKALI di Supabase Dashboard → SQL Editor proyek qwrt, sesudah 010.
--
-- Menambah kolom penimpa di staf_web. Kolom null = ikut Bioku. Sinkron tidak menyentuh staf_web.
-- Hanya menyentuh skema cuti_staf. Satu blok DO = satu transaksi.
-- =============================================================
do $m011$
begin
  if to_regclass('cuti_staf.keluarga_bioku') is null then
    raise exception 'Jalankan 010 dulu. Tidak ada yang diubah.';
  end if;
  if exists (select 1 from information_schema.columns
              where table_schema = 'cuti_staf' and table_name = 'staf_web' and column_name = 'no_bpjs_tk') then
    raise exception '011 sudah pernah dijalankan (staf_web.no_bpjs_tk sudah ada). Tidak ada yang diubah.';
  end if;

  alter table cuti_staf.staf_web
    add column no_bpjs_tk  text,
    add column no_bpjs_kes text,
    add column no_inhealth text;
end
$m011$;

-- SQL Editor tidak menampilkan NOTICE; baris ini hanya tercapai bila blok di atas berhasil.
select '011 OK' as hasil,
  exists (select 1 from information_schema.columns
           where table_schema = 'cuti_staf' and table_name = 'staf_web' and column_name = 'no_inhealth') as kolom_ada;
