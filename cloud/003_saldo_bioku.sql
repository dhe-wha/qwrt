-- =============================================================
-- 003 — saldo cuti mengikuti perhitungan Bioku
-- Jalankan SEKALI di Supabase Dashboard → SQL Editor, sesudah 001.
--
-- Sebelumnya: hak cuti per tahun kalender dari tabel Bioku saldo_cuti — tabel itu
-- ternyata kosong. Bioku menghitung hak cuti per periode tanggal masuk (dengan hangus)
-- lewat fungsi saldo_cuti_berlaku(no_karyawan, 'CT').
--
-- Sesudah: tabel saldo_bioku menyimpan hasil fungsi itu saat sinkron. Sisa di web =
-- sisa Bioku − cuti Tahunan aktif yang diajukan di web sejak awal periode berlaku.
-- Web terpisah dari Bioku: pengajuan di web tidak pernah masuk Bioku.
--
-- Hanya menyentuh skema cuti_staf. Satu blok DO = satu transaksi.
-- Menghapus tabel hak_cuti HANYA bila kosong; kalau berisi, berhenti tanpa mengubah apa pun.
-- =============================================================
do $m003$
declare
  v_public_awal  int;
  v_public_akhir int;
  v_n            bigint;
begin
  -- ---------- gerbang ----------
  if not exists (select 1 from pg_namespace where nspname = 'cuti_staf') then
    raise exception 'Skema cuti_staf belum ada — jalankan 001 dulu. Tidak ada yang diubah.';
  end if;
  if to_regclass('cuti_staf.saldo_bioku') is not null then
    raise exception '003 sudah pernah dijalankan (saldo_bioku sudah ada). Tidak ada yang diubah.';
  end if;
  if to_regclass('cuti_staf.hak_cuti') is not null then
    execute 'select count(*) from cuti_staf.hak_cuti' into v_n;
    if v_n > 0 then
      raise exception 'cuti_staf.hak_cuti berisi % baris — tidak dihapus. Tidak ada yang diubah.', v_n;
    end if;
  end if;
  select count(*) into v_public_awal from information_schema.tables where table_schema = 'public';

  -- ---------- ganti struktur ----------
  drop view if exists cuti_staf.v_saldo_cuti;
  drop table if exists cuti_staf.hak_cuti;

  create table cuti_staf.saldo_bioku (
    no_karyawan        text primary key references cuti_staf.staf(no_karyawan) on delete restrict,
    hak                integer not null default 0,   -- hak CT periode yang masih berlaku (Bioku)
    terpakai           integer not null default 0,   -- terpakai menurut Bioku
    sisa               integer not null default 0,   -- sisa menurut Bioku saat sinkron
    awal_berlaku       date,                         -- awal periode hak yang masih berlaku
    hangus_berikutnya  date,
    disinkron_pada     timestamptz not null default now()
  );

  -- Sisa web = sisa Bioku − Tahunan aktif di web sejak awal periode berlaku
  -- (kalau Bioku tidak punya periode, semua Tahunan aktif di web dihitung).
  create view cuti_staf.v_saldo_cuti with (security_invoker = true) as
  select s.no_karyawan,
         coalesce(b.hak, 0)                          as hak,
         coalesce(b.terpakai, 0)                     as terpakai_bioku,
         coalesce(w.hari, 0)::int                    as terpakai_web,
         (coalesce(b.sisa, 0) - coalesce(w.hari, 0))::int as sisa,
         b.awal_berlaku,
         b.hangus_berikutnya,
         b.disinkron_pada
    from cuti_staf.staf s
    left join cuti_staf.saldo_bioku b on b.no_karyawan = s.no_karyawan
    left join lateral (
          select sum(p.jumlah_hari) as hari
            from cuti_staf.pengajuan_cuti p
           where p.no_karyawan = s.no_karyawan
             and p.status = 'aktif'
             and p.type_cuti = 'Tahunan'
             and (b.awal_berlaku is null or p.mulai >= b.awal_berlaku)
         ) w on true;

  alter table cuti_staf.saldo_bioku enable row level security;
  create policy saldo_baca on cuti_staf.saldo_bioku
    for select to authenticated using (cuti_staf.boleh());

  revoke all on cuti_staf.saldo_bioku, cuti_staf.v_saldo_cuti from public, anon;
  grant select on cuti_staf.saldo_bioku, cuti_staf.v_saldo_cuti to authenticated;
  grant all on cuti_staf.saldo_bioku, cuti_staf.v_saldo_cuti to service_role;

  -- ---------- pemeriksaan akhir ----------
  select count(*) into v_public_akhir from information_schema.tables where table_schema = 'public';
  if v_public_akhir <> v_public_awal then
    raise exception 'GAGAL: jumlah tabel public berubah (% → %)', v_public_awal, v_public_akhir;
  end if;
  if to_regclass('cuti_staf.hak_cuti') is not null
     or not (select relrowsecurity from pg_class where oid = 'cuti_staf.saldo_bioku'::regclass) then
    raise exception 'GAGAL: hak_cuti masih ada atau RLS saldo_bioku tidak aktif';
  end if;
  raise notice '003 OK: saldo_bioku dibuat (RLS aktif), hak_cuti dihapus, public tetap % tabel', v_public_akhir;
end
$m003$;

-- SQL Editor tidak menampilkan NOTICE; baris ini hanya tercapai bila blok di atas berhasil.
select '003 OK' as hasil,
       to_regclass('cuti_staf.saldo_bioku') is not null as saldo_bioku_ada,
       to_regclass('cuti_staf.hak_cuti') is null       as hak_cuti_terhapus;
