-- =============================================================
-- 004 — riwayat pengajuan cuti staf dari Bioku (hanya untuk dilihat)
-- Jalankan SEKALI di Supabase Dashboard → SQL Editor, sesudah 003.
--
-- Diisi oleh sinkron-staf.sh. Web hanya boleh membaca: tidak ada insert/update/delete
-- untuk pengguna login. Saldo tidak berubah: sisa dari Bioku sudah memperhitungkan
-- riwayat ini.
-- Hanya menyentuh skema cuti_staf. Satu blok DO = satu transaksi.
-- =============================================================
do $m004$
declare
  v_public_awal  int;
  v_public_akhir int;
begin
  if to_regclass('cuti_staf.saldo_bioku') is null then
    raise exception 'Jalankan 001 dan 003 dulu. Tidak ada yang diubah.';
  end if;
  if to_regclass('cuti_staf.riwayat_bioku') is not null then
    raise exception '004 sudah pernah dijalankan (riwayat_bioku sudah ada). Tidak ada yang diubah.';
  end if;
  select count(*) into v_public_awal from information_schema.tables where table_schema = 'public';

  create table cuti_staf.riwayat_bioku (
    id              bigint primary key,            -- id pengajuan_cuti di Bioku
    no_karyawan     text not null references cuti_staf.staf(no_karyawan) on delete restrict,
    tgl_pengajuan   date,
    kode_tipe       text,                          -- kode Bioku (CT, CP, P21, ...)
    nama_tipe       text,                          -- nama dari master tipe_absensi Bioku
    mulai           date,
    sampai          date,
    jumlah_hari     integer,
    keterangan      text,
    delegasi        text,
    status          text,                          -- status di Bioku (riwayat, draft, dicetak, ...)
    disinkron_pada  timestamptz not null default now()
  );
  create index riwayat_bioku_kry_idx on cuti_staf.riwayat_bioku(no_karyawan);

  alter table cuti_staf.riwayat_bioku enable row level security;
  create policy riwayat_baca on cuti_staf.riwayat_bioku
    for select to authenticated using (cuti_staf.boleh());

  revoke all on cuti_staf.riwayat_bioku from public, anon;
  grant select on cuti_staf.riwayat_bioku to authenticated;
  grant all on cuti_staf.riwayat_bioku to service_role;

  select count(*) into v_public_akhir from information_schema.tables where table_schema = 'public';
  if v_public_akhir <> v_public_awal then
    raise exception 'GAGAL: jumlah tabel public berubah (% → %)', v_public_awal, v_public_akhir;
  end if;
  if not (select relrowsecurity from pg_class where oid = 'cuti_staf.riwayat_bioku'::regclass) then
    raise exception 'GAGAL: RLS riwayat_bioku tidak aktif';
  end if;
end
$m004$;

-- SQL Editor tidak menampilkan NOTICE; baris ini hanya tercapai bila blok di atas berhasil.
select '004 OK' as hasil, to_regclass('cuti_staf.riwayat_bioku') is not null as riwayat_bioku_ada;
