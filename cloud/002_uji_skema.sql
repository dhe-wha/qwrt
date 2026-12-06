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
  -- sisa CT dari Bioku saat sinkron: hak 24, terpakai 13, sisa 11, periode berlaku sejak 2025-01-16
  insert into cuti_staf.saldo_bioku(no_karyawan, hak, terpakai, sisa, awal_berlaku, hangus_berikutnya)
    values ('UJI-1', 24, 13, 11, '2025-01-16', '2027-01-16');

  insert into cuti_staf.pengajuan_cuti(no_karyawan, type_cuti, mulai, sampai, jumlah_hari)
    values ('UJI-1', 'Tahunan', '2026-03-02', '2026-03-04', 3);           -- dihitung
  insert into cuti_staf.pengajuan_cuti(no_karyawan, type_cuti, mulai, sampai, jumlah_hari)
    values ('UJI-1', 'Tahunan', '2024-12-02', '2024-12-03', 2);           -- sebelum periode berlaku: tidak dihitung
  insert into cuti_staf.pengajuan_cuti(no_karyawan, type_cuti, mulai, sampai, jumlah_hari)
    values ('UJI-1', 'Tahunan', '2026-05-11', '2026-05-12', 2) returning id into v_id;
  insert into cuti_staf.pengajuan_cuti(no_karyawan, type_cuti, mulai, sampai, jumlah_hari)
    values ('UJI-1', 'Menikah', '2026-07-01', '2026-07-03', 3);           -- bukan Tahunan: tidak dihitung
  update cuti_staf.pengajuan_cuti set status = 'batal' where id = v_id;   -- batal: tidak dihitung

  select sisa into v_sisa from cuti_staf.v_saldo_cuti where no_karyawan = 'UJI-1';
  if v_sisa is distinct from 8 then
    raise exception 'UJI GAGAL: sisa harus 8 (11 dari Bioku - 3 Tahunan web), dapat %', v_sisa;
  end if;

  -- staf tanpa baris saldo_bioku tetap muncul di view dengan sisa 0
  insert into cuti_staf.staf(no_karyawan, nama, status) values ('UJI-2', 'Staf Uji Tanpa Saldo', 'Aktif');
  select sisa into v_sisa from cuti_staf.v_saldo_cuti where no_karyawan = 'UJI-2';
  if v_sisa is distinct from 0 then
    raise exception 'UJI GAGAL: staf tanpa saldo Bioku harus sisa 0, dapat %', v_sisa;
  end if;

  begin
    insert into cuti_staf.pengajuan_cuti(no_karyawan, type_cuti, mulai, sampai, jumlah_hari)
      values ('UJI-1', 'Duka', '2026-08-05', '2026-08-01', -3);
    raise exception 'UJI GAGAL: sampai < mulai seharusnya ditolak';
  exception when check_violation then null;
  end;

  begin
    insert into cuti_staf.pengajuan_cuti(no_karyawan, type_cuti, mulai, sampai, jumlah_hari)
      values ('UJI-1', 'Duka', '2026-08-01', '2026-08-03', 5);
    raise exception 'UJI GAGAL: jumlah_hari yang tidak cocok dengan tanggal seharusnya ditolak';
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
  insert into cuti_staf.pengajuan_cuti(no_karyawan, type_cuti, mulai, sampai, jumlah_hari)
    values ('UJI-1', 'Lainnya', '2026-09-01', '2026-09-01', 1);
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
