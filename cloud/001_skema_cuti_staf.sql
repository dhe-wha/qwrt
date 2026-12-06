-- =============================================================
-- Skema cuti_staf — web pengajuan cuti staf
-- Jalankan SEKALI di Supabase Dashboard → SQL Editor.
--
-- Semua objek ada di skema cuti_staf. Berkas ini TIDAK membuat,
-- mengubah, atau menghapus apa pun di skema public atau skema lain.
-- Seluruh isi SATU blok DO = satu perintah = satu transaksi, bagaimanapun
-- SQL Editor memecah perintah. Gagal di mana pun = tidak ada yang tertinggal.
-- (Versi pertama memakai begin/commit + tabel sementara; SQL Editor Supabase
--  menjalankannya terpisah sehingga tabel sementara hilang sebelum diperiksa.)
-- Kalau cuti_staf sudah ada, berkas berhenti sebelum mengubah apa pun.
-- =============================================================
do $migrasi$
declare
  v_public_awal  int;
  v_public_akhir int;
  v_tabel        int;
  v_rls          int;
begin
  -- ---------- 1. Gerbang ----------
  if exists (select 1 from pg_namespace where nspname = 'cuti_staf') then
    raise exception 'cuti_staf sudah ada — hentikan. Tidak ada yang diubah. Isi skemanya: %',
      (select coalesce(string_agg(table_name, ', '), '(kosong)')
         from information_schema.tables where table_schema = 'cuti_staf');
  end if;
  select count(*) into v_public_awal from information_schema.tables where table_schema = 'public';

  -- ---------- 2. Skema dan tabel ----------
  create schema cuti_staf;

  create table cuti_staf.staf (
    no_karyawan     text primary key,
    nik             text,
    nama            text not null,
    perusahaan      text,
    departemen      text,          -- nama departemen, bukan kode
    jabatan         text,
    tgl_join        date,
    status          text not null default 'Aktif',
    disinkron_pada  timestamptz not null default now()
  );

  create table cuti_staf.hak_cuti (
    no_karyawan  text not null references cuti_staf.staf(no_karyawan) on delete restrict,
    tahun        integer not null,
    hak_cuti     integer not null default 0,
    primary key (no_karyawan, tahun)
  );

  create table cuti_staf.pengajuan_cuti (
    id             bigint generated always as identity primary key,
    no_karyawan    text not null references cuti_staf.staf(no_karyawan) on delete restrict,
    tgl_pengajuan  date not null default current_date,
    type_cuti      text not null
                   check (type_cuti in ('Tahunan','Melahirkan','Menikah','Duka','Lainnya')),
    mulai          date not null,
    sampai         date not null,
    jumlah_hari    integer not null,
    keterangan     text,
    delegasi       text,
    no_telp        text,
    status         text not null default 'aktif' check (status in ('aktif','batal')),
    dibuat_pada    timestamptz not null default now(),
    constraint cuti_tanggal_urut check (sampai >= mulai),
    constraint cuti_jumlah_cocok check (jumlah_hari = sampai - mulai + 1)
  );
  create index pengajuan_cuti_kry_idx   on cuti_staf.pengajuan_cuti(no_karyawan);
  create index pengajuan_cuti_mulai_idx on cuti_staf.pengajuan_cuti(mulai);

  -- daftar email yang boleh memakai web ini; diisi manual di dashboard
  create table cuti_staf.pengguna (
    email  text primary key
  );

  -- ---------- 3. Fungsi akses ----------
  -- Email dibaca langsung dari klaim JWT yang dipasang PostgREST (format baru
  -- request.jwt.claims dan format lama request.jwt.claim.email), supaya tidak
  -- bergantung pada versi auth.email() di proyek.
  create function cuti_staf.boleh() returns boolean
  language sql stable security definer
  set search_path = ''
  as $fn$
    select exists (
      select 1 from cuti_staf.pengguna p
       where lower(p.email) = lower(coalesce(
               nullif(current_setting('request.jwt.claim.email', true), ''),
               nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'email'))
    );
  $fn$;

  -- ---------- 4. Saldo ----------
  -- Hanya cuti Tahunan yang berstatus aktif yang memotong saldo.
  create view cuti_staf.v_saldo_cuti with (security_invoker = true) as
  select h.no_karyawan,
         h.tahun,
         h.hak_cuti,
         coalesce(sum(p.jumlah_hari) filter (where p.id is not null), 0)::int as terpakai,
         (h.hak_cuti - coalesce(sum(p.jumlah_hari) filter (where p.id is not null), 0))::int as sisa
    from cuti_staf.hak_cuti h
    left join cuti_staf.pengajuan_cuti p
           on p.no_karyawan = h.no_karyawan
          and p.status = 'aktif'
          and p.type_cuti = 'Tahunan'
          and extract(year from p.mulai)::int = h.tahun
   group by h.no_karyawan, h.tahun, h.hak_cuti;

  -- ---------- 5. RLS ----------
  alter table cuti_staf.staf           enable row level security;
  alter table cuti_staf.hak_cuti       enable row level security;
  alter table cuti_staf.pengajuan_cuti enable row level security;
  alter table cuti_staf.pengguna       enable row level security;  -- tanpa policy: tertutup

  create policy staf_baca on cuti_staf.staf
    for select to authenticated using (cuti_staf.boleh());
  create policy hak_baca on cuti_staf.hak_cuti
    for select to authenticated using (cuti_staf.boleh());
  create policy cuti_baca on cuti_staf.pengajuan_cuti
    for select to authenticated using (cuti_staf.boleh());
  create policy cuti_tambah on cuti_staf.pengajuan_cuti
    for insert to authenticated with check (cuti_staf.boleh());
  create policy cuti_ubah on cuti_staf.pengajuan_cuti
    for update to authenticated using (cuti_staf.boleh()) with check (cuti_staf.boleh());

  -- ---------- 6. Hak akses ----------
  revoke all on schema cuti_staf from public;
  grant usage on schema cuti_staf to authenticated, service_role;

  revoke all on all tables in schema cuti_staf from public, anon;
  grant select on cuti_staf.staf, cuti_staf.hak_cuti, cuti_staf.v_saldo_cuti to authenticated;
  grant select, insert, update on cuti_staf.pengajuan_cuti to authenticated;
  grant all on all tables in schema cuti_staf to service_role;

  revoke all on function cuti_staf.boleh() from public, anon;
  grant execute on function cuti_staf.boleh() to authenticated, service_role;

  -- ---------- 7. Pemeriksaan akhir ----------
  select count(*) into v_public_akhir from information_schema.tables where table_schema = 'public';
  if v_public_akhir <> v_public_awal then
    raise exception 'GAGAL: jumlah tabel public berubah (% → %)', v_public_awal, v_public_akhir;
  end if;

  select count(*) into v_tabel from pg_tables
   where schemaname = 'cuti_staf' and tablename in ('staf','hak_cuti','pengajuan_cuti','pengguna');
  select count(*) into v_rls from pg_tables
   where schemaname = 'cuti_staf' and rowsecurity;
  if v_tabel <> 4 or v_rls <> 4 then
    raise exception 'GAGAL: tabel cuti_staf % dari 4, RLS aktif % dari 4', v_tabel, v_rls;
  end if;

  raise notice 'SKEMA OK: 4 tabel di cuti_staf, RLS aktif di semuanya, public tetap % tabel', v_public_akhir;
end
$migrasi$;
