-- =============================================================
-- 007 — data staf bisa diubah di web (penimpa yang tidak ditimpa sinkron)
-- Jalankan SEKALI di Supabase Dashboard → SQL Editor proyek qwrt, sesudah 006.
--
-- staf_web menyimpan nilai yang diubah di web: status, jabatan, departemen, atasan 1/2, tanggal masuk.
-- Kolom yang kosong (null) = ikut Bioku. Sinkron (terima_sinkron) TIDAK menyentuh tabel ini.
-- Hanya menyentuh skema cuti_staf. Satu blok DO = satu transaksi.
-- =============================================================
do $m007$
begin
  if not exists (select 1 from information_schema.columns
                  where table_schema = 'cuti_staf' and table_name = 'pengguna' and column_name = 'nama') then
    raise exception 'Jalankan 006 dulu. Tidak ada yang diubah.';
  end if;
  if to_regclass('cuti_staf.staf_web') is not null then
    raise exception '007 sudah pernah dijalankan (staf_web sudah ada). Tidak ada yang diubah.';
  end if;

  create table cuti_staf.staf_web (
    no_karyawan    text primary key references cuti_staf.staf(no_karyawan) on delete cascade,
    status         text check (status in ('Aktif', 'Non Aktif')),
    jabatan        text,
    departemen     text,
    atasan_1_nama  text,
    atasan_2_nama  text,
    tgl_join       date,
    diubah_pada    timestamptz not null default now()
  );

  alter table cuti_staf.staf_web enable row level security;
  create policy staf_web_semua on cuti_staf.staf_web for all to authenticated
    using (cuti_staf.boleh()) with check (cuti_staf.boleh());
  revoke all on cuti_staf.staf_web from public, anon;
  grant select, insert, update, delete on cuti_staf.staf_web to authenticated;
  grant all on cuti_staf.staf_web to service_role;
end
$m007$;

-- SQL Editor tidak menampilkan NOTICE; baris ini hanya tercapai bila blok di atas berhasil.
select '007 OK' as hasil, to_regclass('cuti_staf.staf_web') is not null as staf_web_ada;
