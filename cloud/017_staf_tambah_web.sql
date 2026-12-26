-- =============================================================
-- 017 — staf baru bisa ditambah dari menu Data Staf (web)
-- Jalankan SEKALI di Supabase Dashboard → SQL Editor proyek qwrt, sesudah 016.
--
-- Baris staf yang ditambah di web ditandai ditambah_pada (diisi = disinkron_pada saat ditambah).
-- Sinkron (terima_sinkron) hanya meng-upsert nomor yang ada di Bioku: bila nanti Bioku punya nomor yang
-- sama, baris itu ditimpa data Bioku dan disinkron_pada bergeser, sehingga tanda "ditambah di web" hilang.
-- Pengguna web hanya boleh MENAMBAH baris bertanda (tidak mengubah/menghapus baris staf mana pun).
-- Hanya menyentuh skema cuti_staf. Satu blok DO = satu transaksi.
-- =============================================================
do $m017$
begin
  if not exists (select 1 from information_schema.columns
                  where table_schema = 'cuti_staf' and table_name = 'keluarga_web' and column_name = 'kuliah') then
    raise exception 'Jalankan 016 dulu. Tidak ada yang diubah.';
  end if;
  if exists (select 1 from information_schema.columns
              where table_schema = 'cuti_staf' and table_name = 'staf' and column_name = 'ditambah_pada') then
    raise exception '017 sudah pernah dijalankan (staf.ditambah_pada sudah ada). Tidak ada yang diubah.';
  end if;

  alter table cuti_staf.staf add column ditambah_pada timestamptz;

  create policy staf_tambah on cuti_staf.staf for insert to authenticated
    with check (cuti_staf.boleh() and ditambah_pada is not null and disinkron_pada = ditambah_pada);
  grant insert (no_karyawan, nik, nama, perusahaan, departemen, jabatan, tgl_join, status, jk,
                atasan_1_nama, atasan_2_nama, ditambah_pada, disinkron_pada)
    on cuti_staf.staf to authenticated;
end
$m017$;

-- SQL Editor tidak menampilkan NOTICE; baris ini hanya tercapai bila blok di atas berhasil.
select '017 OK' as hasil,
  exists (select 1 from information_schema.columns
           where table_schema = 'cuti_staf' and table_name = 'staf' and column_name = 'ditambah_pada') as kolom_ada,
  exists (select 1 from pg_policies where schemaname = 'cuti_staf' and tablename = 'staf' and policyname = 'staf_tambah') as policy_ada;
