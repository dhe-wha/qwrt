-- =============================================================
-- 005 — Form Cuti & Kartu Cuti mengikuti aturan Bioku + Setting Saldo Cuti
-- Jalankan SEKALI di Supabase Dashboard → SQL Editor, sesudah 004.
--
-- Isi:
--  * saldo dihitung seperti Bioku: cuti_staf.saldo_pada() = salinan saldo_cuti_pada Bioku,
--    atas periode Bioku + periode web, dan pemakaian riwayat Bioku + pengajuan web
--  * pengajuan web memakai kode tipe Bioku dan status draft/dicetak/batal
--  * data tambahan untuk form & kartu (kunci identitas, atasan, penandatangan, periode)
--  * periode_web (Setting > Saldo Cuti) dan pengaturan (nama Dibuat/Diperiksa)
--
-- Hanya menyentuh skema cuti_staf. Satu blok DO = satu transaksi.
-- Tabel salinan (riwayat_bioku) dibuat ulang — sinkron mengisinya lagi.
-- pengajuan_cuti (data web) TIDAK dibuang; tipenya dipetakan, statusnya disesuaikan.
-- =============================================================
do $m005$
declare
  v_public_awal  int;
  v_public_akhir int;
  v_lain         text;
begin
  -- ---------- gerbang ----------
  if to_regclass('cuti_staf.riwayat_bioku') is null then
    raise exception 'Jalankan 001, 003, 004 dulu. Tidak ada yang diubah.';
  end if;
  if to_regclass('cuti_staf.periode_bioku') is not null then
    raise exception '005 sudah pernah dijalankan (periode_bioku sudah ada). Tidak ada yang diubah.';
  end if;
  select string_agg(id::text, ', ') into v_lain
    from cuti_staf.pengajuan_cuti where type_cuti not in ('Tahunan','Melahirkan','Menikah','Duka');
  if v_lain is not null then
    raise exception 'Pengajuan web id % bertipe "Lainnya" tidak punya padanan kode Bioku. Ubah tipenya dulu. Tidak ada yang diubah.', v_lain;
  end if;
  select count(*) into v_public_awal from information_schema.tables where table_schema = 'public';

  -- ---------- master dari Bioku ----------
  create table cuti_staf.tipe_cuti (
    kode           text primary key,
    nama           text not null,
    jatah_hari     integer,              -- jatah per kejadian (P21 3 hari, dst.); kosong = tidak dibatasi
    berlaku_untuk  text not null default 'Semua',
    khusus_jk      text,
    aktif          boolean not null default true,
    disinkron_pada timestamptz not null default now()
  );
  -- tipe yang dipakai pengajuan web lama harus ada sebelum dipetakan
  insert into cuti_staf.tipe_cuti(kode, nama) values
    ('CT','CT - CUTI TAHUNAN'), ('H2','H2 - CUTI MELAHIRKAN'),
    ('P21','P21 - IZIN KARYAWAN SENDIRI NIKAH'), ('P23','P23 - IZIN KEMATIAN KELUARGA TERDEKAT');

  create table cuti_staf.perusahaan (
    kode text primary key, nama text not null, disinkron_pada timestamptz not null default now());
  create table cuti_staf.penandatangan (
    perusahaan text not null, level text not null, nama text not null,
    disinkron_pada timestamptz not null default now(),
    primary key (perusahaan, level));

  -- ---------- staf: data tambahan untuk form & kartu ----------
  alter table cuti_staf.staf
    add column kunci          text,      -- identitas_cuti Bioku: semua nomor milik orang yang sama
    add column jk             text,
    add column bagian_nama    text,
    add column tgl_diangkat   date,
    add column atasan_1_nama  text,
    add column atasan_2_nama  text,
    add column nik_kartu      text,      -- NIK nomor Non Staf paling awal (kop kartu), kalau ada
    add column masuk_kartu    date,      -- tanggal masuk/diangkat nomor itu
    add column utuh           boolean not null default true;  -- false = tidak tergabung lewat identitas_cuti

  -- ---------- periode hak cuti ----------
  create table cuti_staf.periode_bioku (
    id             bigint primary key,   -- id saldo_cuti_periode Bioku
    kunci          text not null,
    no_karyawan    text not null,
    tipe_cuti      text not null,
    periode        integer,
    jumlah         integer not null default 0,
    awal           date,
    akhir          date,
    tgl_hangus     date,
    catatan        text,
    disinkron_pada timestamptz not null default now()
  );
  create index periode_bioku_kunci_idx on cuti_staf.periode_bioku(kunci);

  create table cuti_staf.periode_web (
    id          bigint generated always as identity primary key,
    kunci       text not null,
    tipe_cuti   text not null references cuti_staf.tipe_cuti(kode),
    periode     integer,
    jumlah      integer not null check (jumlah >= 0),
    awal        date not null,
    akhir       date not null,
    tgl_hangus  date,
    catatan     text,
    dibuat_pada timestamptz not null default now(),
    constraint periode_web_urut check (akhir >= awal)
  );
  create index periode_web_kunci_idx on cuti_staf.periode_web(kunci);

  -- ---------- riwayat Bioku: dibuat ulang (salinan) ----------
  drop view if exists cuti_staf.v_saldo_cuti;
  drop table cuti_staf.riwayat_bioku;
  create table cuti_staf.riwayat_bioku (
    id              bigint primary key,  -- id pengajuan_cuti Bioku
    kunci           text not null,
    no_karyawan     text not null,       -- nomor aslinya (bisa nomor Non Staf lama)
    tgl_pengajuan   date,
    kode_tipe       text,
    nama_tipe       text,
    mulai           date,
    sampai          date,
    jumlah_hari     integer,
    keterangan      text,
    delegasi        text,
    status          text,
    tgl_matang      date,
    saldo_awal      integer,
    sisa_saldo      integer,
    tanggal_cuti    jsonb,
    disinkron_pada  timestamptz not null default now()
  );
  create index riwayat_bioku_kunci_idx on cuti_staf.riwayat_bioku(kunci);

  -- ---------- pengajuan web: kode tipe Bioku + status Bioku ----------
  alter table cuti_staf.pengajuan_cuti drop constraint if exists pengajuan_cuti_type_cuti_check;
  alter table cuti_staf.pengajuan_cuti drop constraint if exists pengajuan_cuti_status_check;
  alter table cuti_staf.pengajuan_cuti drop constraint if exists cuti_jumlah_cocok;
  alter table cuti_staf.pengajuan_cuti
    add column tanggal_cuti jsonb not null default '[]'::jsonb,
    add column catatan_hrd  text,
    add column saldo_awal   integer not null default 0,
    add column sisa_saldo   integer not null default 0,
    add column diubah_pada  timestamptz;

  update cuti_staf.pengajuan_cuti set type_cuti = case type_cuti
      when 'Tahunan' then 'CT' when 'Melahirkan' then 'H2' when 'Menikah' then 'P21' when 'Duka' then 'P23' end;
  update cuti_staf.pengajuan_cuti set status = 'draft' where status = 'aktif';
  -- pengajuan lama: tanggal yang dicentang = seluruh rentangnya (dulu dihitung hari kalender)
  update cuti_staf.pengajuan_cuti p
     set tanggal_cuti = (select coalesce(jsonb_agg(to_char(d, 'YYYY-MM-DD') order by d), '[]'::jsonb)
                           from generate_series(p.mulai, p.sampai, interval '1 day') d);

  alter table cuti_staf.pengajuan_cuti
    alter column status set default 'draft',
    add constraint pengajuan_cuti_status_check check (status in ('draft','dicetak','batal')),
    add constraint pengajuan_cuti_tipe_fk foreign key (type_cuti) references cuti_staf.tipe_cuti(kode),
    add constraint cuti_jumlah_tanggal check (jumlah_hari = jsonb_array_length(tanggal_cuti));

  -- ---------- pengaturan (nama Dibuat/Diperiksa di kaki kartu) ----------
  create table cuti_staf.pengaturan (kunci text primary key, nilai text);
  insert into cuti_staf.pengaturan(kunci, nilai) values
    ('kartu_dibuat_nama', ''), ('kartu_dibuat_jabatan', ''),
    ('kartu_diperiksa_nama', ''), ('kartu_diperiksa_jabatan', '');

  -- ---------- saldo seperti Bioku ----------
  -- SALINAN saldo_cuti_pada Bioku (aturan 1-3 di bawah sama kata per kata). Bedanya hanya sumber data:
  -- periode = periode_bioku + periode_web; pemakaian = riwayat_bioku + pengajuan_cuti web.
  -- p_abaikan menunjuk id pengajuan WEB (pengajuan yang sedang dibuka tidak mengurangi saldonya sendiri).
  create function cuti_staf.saldo_pada(p_no_karyawan text, p_tanggal date, p_abaikan bigint default null,
                                       p_tipe text default 'CT')
  returns table(hak integer, terpakai integer, saldo integer, awal_berlaku date)
  language plpgsql stable
  set search_path = ''
  as $fn$
  declare
    v_kunci text;
    sisa int[]; b_akhir date[]; b_hangus date[]; b_jumlah int[];
    n int := 0; r record; butuh int; i int;
    v_hutang int := 0;
    v_hak int := 0; v_saldo int := 0; v_awal date;
  begin
    if p_tipe is null or p_tipe not in ('CT','CL','CP','CK') then
      return query select 0, 0, 0, null::date;
      return;
    end if;

    select s.kunci into v_kunci from cuti_staf.staf s where s.no_karyawan = p_no_karyawan;
    if v_kunci is null then v_kunci := 'KRY:' || p_no_karyawan; end if;

    for r in select x.jumlah, x.akhir, x.tgl_hangus from (
               select jumlah, akhir, tgl_hangus, awal, periode from cuti_staf.periode_bioku
                where kunci = v_kunci and tipe_cuti = p_tipe
               union all
               select jumlah, akhir, tgl_hangus, awal, periode from cuti_staf.periode_web
                where kunci = v_kunci and tipe_cuti = p_tipe) x
              order by x.awal, x.periode
    loop
      n := n + 1;
      sisa[n] := r.jumlah; b_jumlah[n] := r.jumlah;
      b_akhir[n] := r.akhir;
      b_hangus[n] := coalesce(r.tgl_hangus, date '9999-12-31');
    end loop;

    if n = 0 then
      return query select 0, 0, 0, null::date;
      return;
    end if;

    for r in select x.mulai, x.jumlah_hari, least(coalesce(x.tgl_pengajuan, x.mulai), x.mulai) as tgl_cek from (
               select b.mulai, b.jumlah_hari, b.tgl_pengajuan, b.id, 0 as asal
                 from cuti_staf.riwayat_bioku b
                where b.kunci = v_kunci and b.kode_tipe = p_tipe and b.status <> 'batal'
                  and b.mulai is not null and b.mulai < p_tanggal
               union all
               select w.mulai, w.jumlah_hari, w.tgl_pengajuan, w.id, 1 as asal
                 from cuti_staf.pengajuan_cuti w
                 join cuti_staf.staf s on s.no_karyawan = w.no_karyawan
                where coalesce(s.kunci, 'KRY:' || s.no_karyawan) = v_kunci
                  and w.type_cuti = p_tipe and w.status <> 'batal'
                  and (p_abaikan is null or w.id <> p_abaikan)
                  and w.mulai is not null and w.mulai < p_tanggal) x
              order by x.mulai, x.asal, x.id
    loop
      /* Aturan 2: periode yang baru matang melunasi pinjaman dulu,
         sebelum dipakai cuti berikutnya. */
      i := 1;
      while v_hutang > 0 and i <= n loop
        if sisa[i] > 0 and b_akhir[i] <= r.mulai and b_hangus[i] >= r.tgl_cek then
          if sisa[i] >= v_hutang then
            sisa[i] := sisa[i] - v_hutang; v_hutang := 0;
          else
            v_hutang := v_hutang - sisa[i]; sisa[i] := 0;
          end if;
        end if;
        i := i + 1;
      end loop;

      butuh := coalesce(r.jumlah_hari, 0);
      i := 1;
      while butuh > 0 and i <= n loop
        if sisa[i] > 0 and b_akhir[i] <= r.mulai and b_hangus[i] >= r.tgl_cek then
          if sisa[i] >= butuh then
            sisa[i] := sisa[i] - butuh; butuh := 0;
          else
            butuh := butuh - sisa[i]; sisa[i] := 0;
          end if;
        end if;
        i := i + 1;
      end loop;

      /* Aturan 1: yang tidak tertutup jadi pinjaman, BUKAN dibuang. */
      if butuh > 0 then v_hutang := v_hutang + butuh; end if;
    end loop;

    /* Pelunasan terakhir, memakai periode yang berlaku pada tanggal yang ditanyakan. */
    i := 1;
    while v_hutang > 0 and i <= n loop
      if sisa[i] > 0 and b_akhir[i] <= p_tanggal and b_hangus[i] >= p_tanggal then
        if sisa[i] >= v_hutang then
          sisa[i] := sisa[i] - v_hutang; v_hutang := 0;
        else
          v_hutang := v_hutang - sisa[i]; sisa[i] := 0;
        end if;
      end if;
      i := i + 1;
    end loop;

    for i in 1..n loop
      if b_akhir[i] <= p_tanggal and b_hangus[i] >= p_tanggal then
        v_hak   := v_hak + b_jumlah[i];
        v_saldo := v_saldo + sisa[i];
        if v_awal is null then v_awal := b_akhir[i]; end if;
      end if;
    end loop;

    /* Aturan 3: pinjaman yang belum lunas tetap mengurangi. */
    v_saldo := v_saldo - v_hutang;

    return query select v_hak, v_hak - v_saldo, v_saldo, v_awal;
  end
  $fn$;

  -- Sisa CT hari ini per staf (Data Staf), dengan angka Bioku saat sinkron sebagai pembanding.
  create view cuti_staf.v_saldo_cuti with (security_invoker = true) as
  select s.no_karyawan, x.hak, x.terpakai, x.saldo as sisa, x.awal_berlaku,
         b.sisa as sisa_bioku, b.disinkron_pada
    from cuti_staf.staf s
    cross join lateral cuti_staf.saldo_pada(s.no_karyawan, current_date, null, 'CT') x
    left join cuti_staf.saldo_bioku b on b.no_karyawan = s.no_karyawan;

  -- ---------- RLS ----------
  alter table cuti_staf.tipe_cuti     enable row level security;
  alter table cuti_staf.perusahaan    enable row level security;
  alter table cuti_staf.penandatangan enable row level security;
  alter table cuti_staf.periode_bioku enable row level security;
  alter table cuti_staf.periode_web   enable row level security;
  alter table cuti_staf.riwayat_bioku enable row level security;
  alter table cuti_staf.pengaturan    enable row level security;

  create policy tipe_baca  on cuti_staf.tipe_cuti     for select to authenticated using (cuti_staf.boleh());
  create policy pt_baca    on cuti_staf.perusahaan    for select to authenticated using (cuti_staf.boleh());
  create policy ttd_baca   on cuti_staf.penandatangan for select to authenticated using (cuti_staf.boleh());
  create policy pb_baca    on cuti_staf.periode_bioku for select to authenticated using (cuti_staf.boleh());
  create policy riwayat_baca on cuti_staf.riwayat_bioku for select to authenticated using (cuti_staf.boleh());
  create policy pw_semua   on cuti_staf.periode_web   for all    to authenticated
    using (cuti_staf.boleh()) with check (cuti_staf.boleh());
  create policy atur_baca  on cuti_staf.pengaturan    for select to authenticated using (cuti_staf.boleh());
  create policy atur_ubah  on cuti_staf.pengaturan    for update to authenticated
    using (cuti_staf.boleh()) with check (cuti_staf.boleh());

  -- ---------- hak akses ----------
  revoke all on cuti_staf.tipe_cuti, cuti_staf.perusahaan, cuti_staf.penandatangan, cuti_staf.periode_bioku,
                cuti_staf.periode_web, cuti_staf.riwayat_bioku, cuti_staf.pengaturan, cuti_staf.v_saldo_cuti
    from public, anon;
  grant select on cuti_staf.tipe_cuti, cuti_staf.perusahaan, cuti_staf.penandatangan, cuti_staf.periode_bioku,
                  cuti_staf.riwayat_bioku, cuti_staf.v_saldo_cuti to authenticated;
  grant select, insert, update, delete on cuti_staf.periode_web to authenticated;
  grant select, update on cuti_staf.pengaturan to authenticated;
  grant all on all tables in schema cuti_staf to service_role;
  revoke all on function cuti_staf.saldo_pada(text, date, bigint, text) from public, anon;
  grant execute on function cuti_staf.saldo_pada(text, date, bigint, text) to authenticated, service_role;

  -- ---------- penerima sinkron (dipanggil sinkron-staf.sh dengan kunci service_role) ----------
  -- Satu panggilan = satu transaksi. Tabel salinan murni (periode_bioku, riwayat_bioku, perusahaan,
  -- penandatangan) DIGANTI isinya, supaya baris yang dihapus di Bioku ikut hilang di sini.
  -- staf, saldo_bioku, tipe_cuti di-upsert (dirujuk data web; staf yang hilang dari Bioku tetap ada).
  -- pengajuan_cuti, periode_web, pengaturan, pengguna (data web) TIDAK disentuh.
  create function cuti_staf.terima_sinkron(p jsonb)
  returns jsonb
  language plpgsql
  set search_path = ''
  as $fn$
  begin
    insert into cuti_staf.tipe_cuti(kode, nama, jatah_hari, berlaku_untuk, khusus_jk, aktif, disinkron_pada)
    select x.kode, x.nama, x.jatah_hari, coalesce(x.berlaku_untuk, 'Semua'), x.khusus_jk, coalesce(x.aktif, true), now()
      from jsonb_to_recordset(p->'tipe_cuti') as x(kode text, nama text, jatah_hari int, berlaku_untuk text,
                                                   khusus_jk text, aktif boolean)
    on conflict (kode) do update set nama = excluded.nama, jatah_hari = excluded.jatah_hari,
      berlaku_untuk = excluded.berlaku_untuk, khusus_jk = excluded.khusus_jk, aktif = excluded.aktif,
      disinkron_pada = excluded.disinkron_pada;

    insert into cuti_staf.staf(no_karyawan, nik, nama, perusahaan, departemen, jabatan, tgl_join, status,
                               kunci, jk, bagian_nama, tgl_diangkat, atasan_1_nama, atasan_2_nama,
                               nik_kartu, masuk_kartu, utuh, disinkron_pada)
    select x.no_karyawan, x.nik, x.nama, x.perusahaan, x.departemen, x.jabatan, x.tgl_join, x.status,
           x.kunci, x.jk, x.bagian_nama, x.tgl_diangkat, x.atasan_1_nama, x.atasan_2_nama,
           x.nik_kartu, x.masuk_kartu, coalesce(x.utuh, true), now()
      from jsonb_to_recordset(p->'staf') as x(no_karyawan text, nik text, nama text, perusahaan text,
             departemen text, jabatan text, tgl_join date, status text, kunci text, jk text, bagian_nama text,
             tgl_diangkat date, atasan_1_nama text, atasan_2_nama text, nik_kartu text, masuk_kartu date, utuh boolean)
    on conflict (no_karyawan) do update set nik = excluded.nik, nama = excluded.nama,
      perusahaan = excluded.perusahaan, departemen = excluded.departemen, jabatan = excluded.jabatan,
      tgl_join = excluded.tgl_join, status = excluded.status, kunci = excluded.kunci, jk = excluded.jk,
      bagian_nama = excluded.bagian_nama, tgl_diangkat = excluded.tgl_diangkat,
      atasan_1_nama = excluded.atasan_1_nama, atasan_2_nama = excluded.atasan_2_nama,
      nik_kartu = excluded.nik_kartu, masuk_kartu = excluded.masuk_kartu, utuh = excluded.utuh,
      disinkron_pada = excluded.disinkron_pada;

    insert into cuti_staf.saldo_bioku(no_karyawan, hak, terpakai, sisa, awal_berlaku, hangus_berikutnya, disinkron_pada)
    select x.no_karyawan, coalesce(x.hak, 0), coalesce(x.terpakai, 0), coalesce(x.sisa, 0),
           x.awal_berlaku, x.hangus_berikutnya, now()
      from jsonb_to_recordset(p->'saldo') as x(no_karyawan text, hak int, terpakai int, sisa int,
                                              awal_berlaku date, hangus_berikutnya date)
    on conflict (no_karyawan) do update set hak = excluded.hak, terpakai = excluded.terpakai,
      sisa = excluded.sisa, awal_berlaku = excluded.awal_berlaku,
      hangus_berikutnya = excluded.hangus_berikutnya, disinkron_pada = excluded.disinkron_pada;

    delete from cuti_staf.perusahaan where true;    -- "where true": safeupdate Supabase menolak DELETE tanpa WHERE lewat API
    insert into cuti_staf.perusahaan(kode, nama)
    select x.kode, x.nama from jsonb_to_recordset(p->'perusahaan') as x(kode text, nama text);

    delete from cuti_staf.penandatangan where true;
    insert into cuti_staf.penandatangan(perusahaan, level, nama)
    select x.perusahaan, x.level, x.nama from jsonb_to_recordset(p->'penandatangan') as x(perusahaan text, level text, nama text);

    delete from cuti_staf.periode_bioku where true;
    insert into cuti_staf.periode_bioku(id, kunci, no_karyawan, tipe_cuti, periode, jumlah, awal, akhir, tgl_hangus, catatan)
    select x.id, x.kunci, x.no_karyawan, coalesce(x.tipe_cuti, 'CT'), x.periode, coalesce(x.jumlah, 0),
           x.awal, x.akhir, x.tgl_hangus, x.catatan
      from jsonb_to_recordset(p->'periode') as x(id bigint, kunci text, no_karyawan text, tipe_cuti text,
             periode int, jumlah int, awal date, akhir date, tgl_hangus date, catatan text);

    delete from cuti_staf.riwayat_bioku where true;
    insert into cuti_staf.riwayat_bioku(id, kunci, no_karyawan, tgl_pengajuan, kode_tipe, nama_tipe, mulai, sampai,
                                        jumlah_hari, keterangan, delegasi, status, tgl_matang, saldo_awal, sisa_saldo, tanggal_cuti)
    select x.id, x.kunci, x.no_karyawan, x.tgl_pengajuan, x.kode_tipe, x.nama_tipe, x.mulai, x.sampai,
           x.jumlah_hari, x.keterangan, x.delegasi, x.status, x.tgl_matang, x.saldo_awal, x.sisa_saldo, x.tanggal_cuti
      from jsonb_to_recordset(p->'riwayat') as x(id bigint, kunci text, no_karyawan text, tgl_pengajuan date,
             kode_tipe text, nama_tipe text, mulai date, sampai date, jumlah_hari int, keterangan text,
             delegasi text, status text, tgl_matang date, saldo_awal int, sisa_saldo int, tanggal_cuti jsonb);

    return jsonb_build_object(
      'tipe_cuti',     (select count(*) from cuti_staf.tipe_cuti),
      'staf',          (select count(*) from cuti_staf.staf),
      'saldo',         (select count(*) from cuti_staf.saldo_bioku),
      'perusahaan',    (select count(*) from cuti_staf.perusahaan),
      'penandatangan', (select count(*) from cuti_staf.penandatangan),
      'periode',       (select count(*) from cuti_staf.periode_bioku),
      'riwayat',       (select count(*) from cuti_staf.riwayat_bioku));
  end
  $fn$;
  revoke all on function cuti_staf.terima_sinkron(jsonb) from public, anon, authenticated;
  grant execute on function cuti_staf.terima_sinkron(jsonb) to service_role;

  -- ---------- pemeriksaan akhir ----------
  select count(*) into v_public_akhir from information_schema.tables where table_schema = 'public';
  if v_public_akhir <> v_public_awal then
    raise exception 'GAGAL: jumlah tabel public berubah (% → %)', v_public_awal, v_public_akhir;
  end if;
  if exists (select 1 from pg_tables where schemaname = 'cuti_staf' and not rowsecurity) then
    raise exception 'GAGAL: ada tabel cuti_staf tanpa RLS: %',
      (select string_agg(tablename, ', ') from pg_tables where schemaname = 'cuti_staf' and not rowsecurity);
  end if;
end
$m005$;

-- SQL Editor tidak menampilkan NOTICE; baris ini hanya tercapai bila blok di atas berhasil.
select '005 OK' as hasil,
       (select count(*) from pg_tables where schemaname = 'cuti_staf') as jumlah_tabel,
       (select count(*) from cuti_staf.pengajuan_cuti) as pengajuan_web_dipertahankan;
