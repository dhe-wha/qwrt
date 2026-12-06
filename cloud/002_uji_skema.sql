-- Uji skema cuti_staf. Aman dijalankan kapan saja, juga di SQL Editor Supabase:
-- semua uji berjalan di sub-blok yang selalu dibatalkan di akhir, jadi tidak ada
-- data uji yang tertinggal (tidak bergantung pada begin/rollback).
-- Hasil benar: NOTICE "UJI LULUS". Hasil salah: ERROR dengan pesan UJI GAGAL.

do $uji$
declare
  v_sisa int;
  v_n    int;
  v_id   bigint;
begin
  begin  -- sub-blok: semua perubahan di dalamnya dibatalkan di akhir
  insert into cuti_staf.staf(no_karyawan, nik, nama, perusahaan, status)
    values ('UJI-1', 'N-UJI', 'Staf Uji', 'BJA', 'Aktif');
  -- periode CT dari Bioku: 12 hari, matang 2025-12-31, hangus 2027-12-31
  update cuti_staf.staf set kunci = 'KUJI-1' where no_karyawan = 'UJI-1';
  insert into cuti_staf.periode_bioku(id, kunci, no_karyawan, tipe_cuti, periode, jumlah, awal, akhir, tgl_hangus)
    values (-1, 'KUJI-1', 'UJI-1', 'CT', 1, 12, '2025-01-01', '2025-12-31', '2027-12-31');

  insert into cuti_staf.pengajuan_cuti(no_karyawan, type_cuti, mulai, sampai, jumlah_hari, tanggal_cuti)
    values ('UJI-1', 'CT', '2026-03-02', '2026-03-04', 3, '["2026-03-02","2026-03-03","2026-03-04"]');   -- dihitung
  insert into cuti_staf.pengajuan_cuti(no_karyawan, type_cuti, mulai, sampai, jumlah_hari, tanggal_cuti)
    values ('UJI-1', 'CT', '2026-05-11', '2026-05-12', 2, '["2026-05-11","2026-05-12"]') returning id into v_id;
  insert into cuti_staf.pengajuan_cuti(no_karyawan, type_cuti, mulai, sampai, jumlah_hari, tanggal_cuti)
    values ('UJI-1', 'P21', '2026-07-01', '2026-07-03', 3, '["2026-07-01","2026-07-02","2026-07-03"]'); -- bukan saldo
  update cuti_staf.pengajuan_cuti set status = 'batal' where id = v_id;                                 -- batal

  select saldo into v_sisa from cuti_staf.saldo_pada('UJI-1', date '2026-12-01', null, 'CT');
  if v_sisa is distinct from 9 then
    raise exception 'UJI GAGAL: saldo harus 9 (12 - 3 CT web), dapat %', v_sisa;
  end if;

  -- periode web ikut dihitung
  insert into cuti_staf.periode_web(kunci, tipe_cuti, jumlah, awal, akhir) values ('KUJI-1', 'CT', 2, '2025-06-01', '2025-06-30');
  select saldo into v_sisa from cuti_staf.saldo_pada('UJI-1', date '2026-12-01', null, 'CT');
  if v_sisa is distinct from 11 then
    raise exception 'UJI GAGAL: dengan periode web 2 hari saldo harus 11, dapat %', v_sisa;
  end if;

  -- staf tanpa periode: saldo 0
  insert into cuti_staf.staf(no_karyawan, nama, status) values ('UJI-2', 'Staf Uji Tanpa Saldo', 'Aktif');
  select saldo into v_sisa from cuti_staf.saldo_pada('UJI-2', current_date, null, 'CT');
  if v_sisa is distinct from 0 then
    raise exception 'UJI GAGAL: staf tanpa periode harus saldo 0, dapat %', v_sisa;
  end if;

  -- jumlah hari harus sama dengan banyaknya tanggal yang dicentang
  begin
    insert into cuti_staf.pengajuan_cuti(no_karyawan, type_cuti, mulai, sampai, jumlah_hari, tanggal_cuti)
      values ('UJI-1', 'CT', '2026-08-03', '2026-08-05', 3, '["2026-08-03","2026-08-05"]');
    raise exception 'UJI GAGAL: jumlah_hari tidak sama dengan tanggal yang dicentang seharusnya ditolak';
  exception when check_violation then null;
  end;

  begin
    insert into cuti_staf.pengajuan_cuti(no_karyawan, type_cuti, mulai, sampai, jumlah_hari)
      values ('UJI-1', 'P23', '2026-08-05', '2026-08-01', 0);
    raise exception 'UJI GAGAL: sampai < mulai seharusnya ditolak';
  exception when check_violation then null;
  end;


  -- RLS: email yang tidak terdaftar tidak melihat apa pun
  perform set_config('request.jwt.claims', '{"email":"orang-lain@uji.invalid","role":"authenticated"}', true);
  execute 'set local role authenticated';
  select count(*) into v_n from cuti_staf.staf;
  execute 'reset role';
  if v_n <> 0 then
    raise exception 'UJI GAGAL: email tak terdaftar melihat % staf', v_n;
  end if;

  -- RLS: email terdaftar melihat datanya dan bisa menulis
  insert into cuti_staf.pengguna(email) values ('pemilik@uji.invalid');
  perform set_config('request.jwt.claims', '{"email":"pemilik@uji.invalid","role":"authenticated"}', true);
  execute 'set local role authenticated';
  select count(*) into v_n from cuti_staf.staf where no_karyawan = 'UJI-1';
  insert into cuti_staf.pengajuan_cuti(no_karyawan, type_cuti, mulai, sampai, jumlah_hari, tanggal_cuti)
    values ('UJI-1', 'H2', '2026-09-01', '2026-09-01', 1, '["2026-09-01"]');
  execute 'reset role';
  if v_n <> 1 then
    raise exception 'UJI GAGAL: email terdaftar seharusnya melihat staf uji, dapat %', v_n;
  end if;

  -- batalkan semua perubahan uji dengan sengaja
  raise exception using errcode = 'P0099', message = 'uji-selesai';
  exception when sqlstate 'P0099' then
    null;  -- semua data uji sudah dibatalkan
  end;

  if exists (select 1 from cuti_staf.staf where no_karyawan like 'UJI-%')
     or exists (select 1 from cuti_staf.pengguna where email = 'pemilik@uji.invalid') then
    raise exception 'UJI GAGAL: data uji tertinggal';
  end if;
  raise notice 'UJI LULUS (data uji sudah dibatalkan)';
end
$uji$;

-- SQL Editor Supabase tidak menampilkan NOTICE. Baris ini hanya tercapai bila blok di atas
-- tidak gagal, dan sekaligus membuktikan tidak ada data uji yang tertinggal.
select 'UJI LULUS' as hasil,
       (select count(*) from cuti_staf.staf where no_karyawan like 'UJI-%') as staf_uji_tertinggal,
       (select count(*) from cuti_staf.pengguna where email = 'pemilik@uji.invalid') as pengguna_uji_tertinggal;
