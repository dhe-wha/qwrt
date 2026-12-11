-- Uji 012: keluarga_web tidak tersentuh sinkron; aturan isian; hanya pengguna terdaftar.
\set ON_ERROR_STOP on
do $$
declare v jsonb; n int;
begin
  v := cuti_staf.terima_sinkron('{"tipe_cuti":[],"saldo":[],"periode":[],"riwayat":[],"perusahaan":[],"penandatangan":[],
    "staf":[{"no_karyawan":"S1","nama":"Ani","status":"Aktif","kunci":"KA"}]}'::jsonb);
  v := cuti_staf.terima_bpjs('{"bpjs":[],"keluarga":[{"id":7,"no_karyawan":"S1","hubungan":"Istri","urutan":1,"nama":"Ina"}]}'::jsonb);
  insert into cuti_staf.keluarga_web(no_karyawan, bioku_id, hubungan, nama) values ('S1', 7, 'Istri', 'Ina Lestari');
  insert into cuti_staf.keluarga_web(no_karyawan, hubungan, nama, tgl_lahir) values ('S1', 'Anak', 'Bayu', '2024-05-01');

  v := cuti_staf.terima_bpjs('{"bpjs":[],"keluarga":[{"id":7,"no_karyawan":"S1","hubungan":"Istri","urutan":1,"nama":"Ina"}]}'::jsonb);
  if (select count(*) from cuti_staf.keluarga_web) <> 2 then raise exception 'UJI GAGAL: keluarga_web tersentuh sinkron'; end if;

  begin
    insert into cuti_staf.keluarga_web(no_karyawan, nama) values ('S1', '  ');
    raise exception 'UJI GAGAL: nama kosong seharusnya ditolak';
  exception when check_violation then null;
  end;
  begin
    insert into cuti_staf.keluarga_web(no_karyawan, hapus) values ('S1', true);
    raise exception 'UJI GAGAL: hapus tanpa bioku_id seharusnya ditolak';
  exception when check_violation then null;
  end;
  begin
    insert into cuti_staf.keluarga_web(no_karyawan, bioku_id, nama) values ('S1', 7, 'Lagi');
    raise exception 'UJI GAGAL: dua penimpa untuk satu baris Bioku seharusnya ditolak';
  exception when unique_violation then null;
  end;
  update cuti_staf.keluarga_web set hapus = true, nama = null where bioku_id = 7;

  perform set_config('request.jwt.claims', '{"email":"orang@uji.invalid","role":"authenticated"}', true);
  execute 'set local role authenticated';
  select count(*) into n from cuti_staf.keluarga_web;
  if n <> 0 then raise exception 'UJI GAGAL: pengguna tak terdaftar bisa membaca keluarga_web'; end if;
  execute 'reset role';
end $$;
select 'UJI 012 LULUS';
