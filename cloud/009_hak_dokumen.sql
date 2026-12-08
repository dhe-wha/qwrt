-- =============================================================
-- 009 — centang hak dokumen per staf: Transport Cuti (Tr_CT), Kompensasi Cuti 5 Tahun (CT_5Thn), Sewa Rumah
-- Jalankan SEKALI di Supabase Dashboard → SQL Editor proyek qwrt, sesudah 008.
--
-- Staf TANPA baris di hak_dokumen = semua dicentang (bawaan). Yang tidak dicentang tidak masuk menu jatuh tempo.
-- Data milik web: sinkron (terima_sinkron) TIDAK menyentuh tabel ini.
-- Hanya menyentuh skema cuti_staf. Satu blok DO = satu transaksi.
-- =============================================================
do $m009$
begin
  if to_regclass('cuti_staf.dokumen_staf') is null then
    raise exception 'Jalankan 008 dulu. Tidak ada yang diubah.';
  end if;
  if to_regclass('cuti_staf.hak_dokumen') is not null then
    raise exception '009 sudah pernah dijalankan (hak_dokumen sudah ada). Tidak ada yang diubah.';
  end if;

  create table cuti_staf.hak_dokumen (
    no_karyawan  text primary key references cuti_staf.staf(no_karyawan) on delete cascade,
    tr_ct        boolean not null default true,   -- Transport Cuti (F-TPCT)
    ct_5thn      boolean not null default true,   -- Kompensasi Cuti Panjang 5 tahun (F-KCPK)
    sewa         boolean not null default true,   -- Sewa Rumah (F-TSRS)
    diubah_pada  timestamptz not null default now()
  );

  alter table cuti_staf.hak_dokumen enable row level security;
  create policy hak_dokumen_semua on cuti_staf.hak_dokumen for all to authenticated
    using (cuti_staf.boleh()) with check (cuti_staf.boleh());
  revoke all on cuti_staf.hak_dokumen from public, anon;
  grant select, insert, update, delete on cuti_staf.hak_dokumen to authenticated;
  grant all on cuti_staf.hak_dokumen to service_role;
end
$m009$;

-- SQL Editor tidak menampilkan NOTICE; baris ini hanya tercapai bila blok di atas berhasil.
select '009 OK' as hasil, to_regclass('cuti_staf.hak_dokumen') is not null as hak_dokumen_ada;
