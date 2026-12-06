-- Uji pembanding: cuti_staf.saldo_pada (cloud) harus sama persis dengan saldo_cuti_pada Bioku
-- untuk data yang sama. Hanya untuk database uji sementara (membuat tabel di skema public).
-- Prasyarat: cloud/001, 003, 004, 005 sudah dijalankan, dan tests/fixtures/bioku_saldo_cuti_pada.sql.
-- Hasil benar: NOTICE "PEMBANDING LULUS: N perbandingan".
\set ON_ERROR_STOP on

-- ---------- tabel Bioku tiruan (kolom yang dibaca saldo_cuti_pada) ----------
create table public.identitas_cuti (no_karyawan text primary key, kunci text not null);
create table public.saldo_cuti_periode (id bigint primary key, no_karyawan text, tipe_cuti text, periode int,
  jumlah int, awal date, akhir date, tgl_hangus date);
create table public.pengajuan_cuti (id bigint primary key, no_karyawan text, type_cuti text, mulai date,
  jumlah_hari int, tgl_pengajuan date, status text);

-- ---------- data acak yang bisa diulang ----------
select setseed(0.42);
-- 60 orang; tiap orang 1-2 nomor (nomor ke-2 = nomor lama Non Staf)
insert into public.identitas_cuti
select 'S' || o, 'K' || o from generate_series(1, 60) o;
insert into public.identitas_cuti
select 'N' || o, 'K' || o from generate_series(1, 60) o where o % 3 = 0;

-- periode CT tahunan per nomor; CP tahunan untuk sebagian
do $$
declare o int; no text; mulai date; th int; id bigint := 0;
begin
  for o in 1..60 loop
    foreach no in array case when o % 3 = 0 then array['N' || o, 'S' || o] else array['S' || o] end loop
      mulai := date '2018-01-01' + (floor(random() * 1500))::int;
      for th in 0..(3 + floor(random() * 4))::int loop
        id := id + 1;
        insert into public.saldo_cuti_periode values (id, no, 'CT', th + 1, 12,
          mulai + make_interval(years => th)::interval,
          (mulai + make_interval(years => th + 1))::date - 1,
          case when random() < 0.15 then null else (mulai + make_interval(years => th + 3))::date end);
      end loop;
      if o % 2 = 0 then
        for th in 2022..2026 loop
          id := id + 1;
          insert into public.saldo_cuti_periode values (id, no, 'CP', th, 4,
            make_date(th, 1, 1), make_date(th, 1, 1), null);
        end loop;
      end if;
    end loop;
  end loop;
end $$;

-- pengajuan acak: tipe CT/CP/CK/P21, sebagian batal, sebagian tanpa tanggal, tgl pengajuan sebelum/sesudah mulai
do $$
declare o int; k int; id bigint := 1000; m date; no text;
begin
  for o in 1..60 loop
    for k in 1..(5 + floor(random() * 25))::int loop
      id := id + 1;
      no := case when o % 3 = 0 and random() < 0.4 then 'N' || o else 'S' || o end;
      m := date '2019-01-01' + (floor(random() * 2900))::int;
      insert into public.pengajuan_cuti values (id, no,
        (array['CT','CT','CT','CT','CP','CK','P21'])[1 + floor(random() * 7)::int],
        case when random() < 0.03 then null else m end,
        1 + floor(random() * 14)::int,
        m + (floor(random() * 40) - 30)::int,
        case when random() < 0.1 then 'batal' when random() < 0.05 then 'hangus' else 'riwayat' end);
    end loop;
  end loop;
end $$;

-- ---------- kasus batas yang disengaja (tanggal tepat sama di setiap perbandingan) ----------
-- Data acak hampir tidak pernah jatuh tepat di batas; tanpa ini, mengganti >= jadi > tidak ketahuan.
insert into public.identitas_cuti values ('E1','KE1'),('E2','KE2'),('E3','KE3'),('E4','KE4');
insert into public.saldo_cuti_periode values
  -- E1: cuti tepat di hari hangus (aturan pemakaian: hangus >= tgl_cek)
  (900001,'E1','CT',1,12,'2024-01-01','2024-12-31','2025-06-30'),
  (900002,'E1','CT',2,12,'2025-01-01','2025-12-31','2026-06-30'),
  -- E2: pinjam dulu, lalu periode matang melunasi tepat di hari hangusnya (aturan 2)
  (900003,'E2','CT',1,12,'2024-01-01','2024-12-31','2025-03-01'),
  (900004,'E2','CT',2,12,'2025-01-01','2025-12-31','2027-12-31'),
  -- E3: cuti tepat di hari periode matang (akhir <= mulai)
  (900005,'E3','CT',1,12,'2024-01-01','2024-12-31','2026-12-31'),
  -- E4: pelunasan terakhir tepat di hari hangus / hari matang (p_tanggal)
  (900006,'E4','CT',1,5,'2024-01-01','2024-12-31','2025-08-15'),
  (900007,'E4','CT',2,12,'2025-01-01','2025-12-31','2027-12-31');
insert into public.pengajuan_cuti values
  (900101,'E1','CT','2025-06-30',3,'2025-06-30','riwayat'),
  (900102,'E1','CT','2025-07-01',2,'2025-07-01','riwayat'),
  (900103,'E2','CT','2024-06-01',4,'2024-06-01','riwayat'),     -- pinjam 4 (belum ada periode matang)
  (900104,'E2','CT','2025-03-01',2,'2025-03-01','riwayat'),     -- hari hangus periode 1: pinjaman dilunasi di sini
  (900105,'E3','CT','2024-12-31',2,'2024-12-31','riwayat'),     -- tepat hari matang
  (900106,'E3','CT','2024-12-30',1,'2024-12-30','riwayat'),     -- sehari sebelum matang: pinjam
  (900107,'E4','CT','2024-06-01',8,'2024-06-01','riwayat');     -- pinjam 8, dilunasi periode 1 (5) + periode 2
insert into cuti_staf.staf(no_karyawan, nama, status, kunci) values
  ('E1','Batas 1','Aktif','KE1'),('E2','Batas 2','Aktif','KE2'),('E3','Batas 3','Aktif','KE3'),('E4','Batas 4','Aktif','KE4');

-- ---------- salin ke cuti_staf persis seperti sinkron ----------
insert into cuti_staf.staf(no_karyawan, nama, status, kunci)
select 'S' || o, 'Staf ' || o, 'Aktif', 'K' || o from generate_series(1, 60) o;
insert into cuti_staf.periode_bioku(id, kunci, no_karyawan, tipe_cuti, periode, jumlah, awal, akhir, tgl_hangus)
select s.id, i.kunci, s.no_karyawan, s.tipe_cuti, s.periode, s.jumlah, s.awal, s.akhir, s.tgl_hangus
  from public.saldo_cuti_periode s join public.identitas_cuti i using (no_karyawan);
insert into cuti_staf.riwayat_bioku(id, kunci, no_karyawan, kode_tipe, mulai, jumlah_hari, tgl_pengajuan, status)
select c.id, i.kunci, c.no_karyawan, c.type_cuti, c.mulai, c.jumlah_hari, c.tgl_pengajuan, c.status
  from public.pengajuan_cuti c join public.identitas_cuti i using (no_karyawan);

-- ---------- bandingkan ----------
do $$
declare
  r record; a record; b record; n int := 0; beda int := 0; contoh text := '';
  n_isi int := 0; n_minus int := 0; n_cp int := 0;
begin
  for r in
    select s.no_karyawan, d::date as tgl, t.tipe
      from cuti_staf.staf s
      cross join (select generate_series(date '2019-06-01', date '2027-06-01', interval '97 days')::date
                  union select unnest(array[date '2024-12-30', date '2024-12-31', date '2025-01-01', date '2025-03-01', date '2025-03-02',
                    date '2025-06-30', date '2025-07-01', date '2025-07-02', date '2025-08-15', date '2025-08-16', date '2025-12-31', date '2026-01-01'])) d(d)
      cross join (values ('CT'), ('CP'), ('CK'), ('P21')) t(tipe)
  loop
    select * into a from public.saldo_cuti_pada(r.no_karyawan, r.tgl, null, r.tipe);
    select * into b from cuti_staf.saldo_pada(r.no_karyawan, r.tgl, null, r.tipe);
    n := n + 1;
    if a.saldo <> 0 then n_isi := n_isi + 1; end if;
    if a.saldo < 0 then n_minus := n_minus + 1; end if;
    if r.tipe = 'CP' and a.hak > 0 then n_cp := n_cp + 1; end if;
    if (a.hak, a.terpakai, a.saldo, a.awal_berlaku) is distinct from (b.hak, b.terpakai, b.saldo, b.awal_berlaku) then
      beda := beda + 1;
      if beda <= 3 then contoh := contoh || format(' [%s %s %s: bioku=%s cloud=%s]', r.no_karyawan, r.tgl, r.tipe, a, b); end if;
    end if;
  end loop;
  if beda > 0 then raise exception 'PEMBANDING GAGAL: % dari % berbeda.%', beda, n, contoh; end if;
  -- uji yang semua hasilnya nol tidak membuktikan apa pun: wajibkan cakupan
  if n_isi < 500 or n_minus < 50 or n_cp < 50 then
    raise exception 'PEMBANDING TIDAK BERMAKNA: saldo<>0 %, minus %, CP berhak % dari %', n_isi, n_minus, n_cp, n;
  end if;
  raise notice 'PEMBANDING LULUS: % perbandingan (saldo<>0: %, minus/pinjam: %, CP berhak: %)', n, n_isi, n_minus, n_cp;
end $$;

-- ---------- pengajuan web = pengajuan Bioku yang sama; periode web = periode Bioku yang sama ----------
do $$
declare a record; b record; v_web bigint; n int := 0;
begin
  -- staf S6: tambahkan CT 5 hari lewat web, dan padanannya di Bioku tiruan
  insert into cuti_staf.pengajuan_cuti(no_karyawan, type_cuti, mulai, sampai, jumlah_hari, tanggal_cuti, status)
    values ('S6', 'CT', '2026-03-02', '2026-03-06', 5,
            '["2026-03-02","2026-03-03","2026-03-04","2026-03-05","2026-03-06"]', 'draft')
    returning id into v_web;
  insert into public.pengajuan_cuti values (999001, 'S6', 'CT', '2026-03-02', 5, '2026-03-02', 'draft');
  -- staf S9: periode web CT 12 hari, padanannya di Bioku tiruan
  insert into cuti_staf.periode_web(kunci, tipe_cuti, periode, jumlah, awal, akhir, tgl_hangus)
    values ('K9', 'CT', 99, 12, '2026-01-01', '2026-12-31', '2028-12-31');
  insert into public.saldo_cuti_periode values (999002, 'S9', 'CT', 99, 12, '2026-01-01', '2026-12-31', '2028-12-31');

  -- termasuk TEPAT di tanggal mulai pengajuan web (mulai < p_tanggal: pengajuan hari itu belum dihitung)
  for a in select * from (values ('S6', date '2026-03-02'), ('S6', date '2026-03-03'), ('S6', date '2026-04-01'), ('S6', date '2027-02-01'), ('S9', date '2027-02-01'), ('S9', date '2027-06-01')) v(no, tgl) loop
    select * into b from public.saldo_cuti_pada(a.no, a.tgl, null, 'CT') x;
    if b is distinct from (select x from cuti_staf.saldo_pada(a.no, a.tgl, null, 'CT') x) then
      raise exception 'PEMBANDING GAGAL (web): % % bioku=% cloud=%', a.no, a.tgl, b,
        (select x from cuti_staf.saldo_pada(a.no, a.tgl, null, 'CT') x);
    end if;
    n := n + 1;
  end loop;

  -- p_abaikan: mengabaikan pengajuan web sendiri = Bioku mengabaikan padanannya
  if (select x from public.saldo_cuti_pada('S6', date '2026-04-01', 999001, 'CT') x)
     is distinct from (select x from cuti_staf.saldo_pada('S6', date '2026-04-01', v_web, 'CT') x) then
    raise exception 'PEMBANDING GAGAL (abaikan)';
  end if;
  raise notice 'PEMBANDING WEB LULUS: % perbandingan + abaikan', n;
end $$;
