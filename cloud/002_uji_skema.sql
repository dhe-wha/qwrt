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
  insert into cuti_staf.hak_cuti(no_karyawan, tahun, hak_cuti) values ('UJI-1', 2026, 12);

  insert into cuti_staf.pengajuan_cuti(no_karyawan, type_cuti, mulai, sampai, jumlah_hari)
    values ('UJI-1', 'Tahunan', '2026-03-02', '2026-03-04', 3);
  insert into cuti_staf.pengajuan_cuti(no_karyawan, type_cuti, mulai, sampai, jumlah_hari)
    values ('UJI-1', 'Tahunan', '2026-05-11', '2026-05-12', 2) returning id into v_id;
  insert into cuti_staf.pengajuan_cuti(no_karyawan, type_cuti, mulai, sampai, jumlah_hari)
    values ('UJI-1', 'Menikah', '2026-07-01', '2026-07-03', 3);
  update cuti_staf.pengajuan_cuti set status = 'batal' where id = v_id;

  select sisa into v_sisa from cuti_staf.v_saldo_cuti where no_karyawan = 'UJI-1' and tahun = 2026;
  if v_sisa is distinct from 9 then
    raise exception 'UJI GAGAL: sisa harus 9 (12 - 3 Tahunan aktif), dapat %', v_sisa;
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

  if exists (select 1 from cuti_staf.staf where no_karyawan = 'UJI-1')
     or exists (select 1 from cuti_staf.pengguna where email = 'pemilik@uji.invalid') then
    raise exception 'UJI GAGAL: data uji tertinggal';
  end if;
  raise notice 'UJI LULUS (data uji sudah dibatalkan)';
end
$uji$;

-- SQL Editor Supabase tidak menampilkan NOTICE. Baris ini hanya tercapai bila blok di atas
-- tidak gagal, dan sekaligus membuktikan tidak ada data uji yang tertinggal.
select 'UJI LULUS' as hasil,
       (select count(*) from cuti_staf.staf where no_karyawan = 'UJI-1') as staf_uji_tertinggal,
       (select count(*) from cuti_staf.pengguna where email = 'pemilik@uji.invalid') as pengguna_uji_tertinggal;
