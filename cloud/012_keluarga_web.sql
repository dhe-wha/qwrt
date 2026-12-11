-- =============================================================
-- 012 — data keluarga staf bisa diubah, dihapus, dan ditambah di web
-- Jalankan SEKALI di Supabase Dashboard → SQL Editor proyek qwrt, sesudah 011.
--
-- keluarga_bioku diisi ulang penuh oleh sinkron, jadi perubahan web disimpan di keluarga_web:
--   bioku_id terisi  = penimpa baris Bioku itu (id staf_keluarga Bioku, stabil); hapus = true menyembunyikannya.
--   bioku_id kosong  = anggota keluarga yang ditambah di web.
-- Sinkron (terima_bpjs) TIDAK menyentuh keluarga_web. Hanya menyentuh skema cuti_staf. Satu blok DO = satu transaksi.
-- =============================================================
do $m012$
begin
  if not exists (select 1 from information_schema.columns
                  where table_schema = 'cuti_staf' and table_name = 'staf_web' and column_name = 'no_bpjs_tk') then
    raise exception 'Jalankan 011 dulu. Tidak ada yang diubah.';
  end if;
  if to_regclass('cuti_staf.keluarga_web') is not null then
    raise exception '012 sudah pernah dijalankan (keluarga_web sudah ada). Tidak ada yang diubah.';
  end if;

  create table cuti_staf.keluarga_web (
    id           bigint generated always as identity primary key,
    no_karyawan  text not null references cuti_staf.staf(no_karyawan) on delete cascade,
    bioku_id     bigint unique,
    hapus        boolean not null default false,
    hubungan     text,
    urutan       int,
    nama         text,
    jk           text,
    tgl_lahir    date,
    no_bpjs_kes  text,
    no_inhealth  text,
    diubah_pada  timestamptz not null default now(),
    check (hapus or nullif(btrim(nama), '') is not null),
    check (not hapus or bioku_id is not null)
  );
  create index keluarga_web_no_idx on cuti_staf.keluarga_web(no_karyawan);

  alter table cuti_staf.keluarga_web enable row level security;
  create policy keluarga_web_semua on cuti_staf.keluarga_web for all to authenticated
    using (cuti_staf.boleh()) with check (cuti_staf.boleh());
  revoke all on cuti_staf.keluarga_web from public, anon;
  grant select, insert, update, delete on cuti_staf.keluarga_web to authenticated;
  grant all on cuti_staf.keluarga_web to service_role;
end
$m012$;

-- SQL Editor tidak menampilkan NOTICE; baris ini hanya tercapai bila blok di atas berhasil.
select '012 OK' as hasil, to_regclass('cuti_staf.keluarga_web') is not null as keluarga_web_ada;
