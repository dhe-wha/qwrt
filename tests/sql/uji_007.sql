-- Uji 007: staf_web tidak tersentuh sinkron, hanya pengguna terdaftar yang bisa menulis, status dibatasi.
\set ON_ERROR_STOP on
do $$
declare v jsonb; n int;
begin
  v := cuti_staf.terima_sinkron('{"tipe_cuti":[],"saldo":[],"periode":[],"riwayat":[],"perusahaan":[],"penandatangan":[],
    "staf":[{"no_karyawan":"S1","nama":"Ani","status":"Aktif","kunci":"KA","jabatan":"Staff"}]}'::jsonb);
  insert into cuti_staf.staf_web(no_karyawan, status, jabatan) values ('S1', 'Non Aktif', 'Kepala Seksi');

  -- sinkron berikutnya: staf ikut Bioku, penimpa web tetap
  v := cuti_staf.terima_sinkron('{"tipe_cuti":[],"saldo":[],"periode":[],"riwayat":[],"perusahaan":[],"penandatangan":[],
    "staf":[{"no_karyawan":"S1","nama":"Ani","status":"Aktif","kunci":"KA","jabatan":"Staff Senior"}]}'::jsonb);
  if (select jabatan from cuti_staf.staf where no_karyawan = 'S1') <> 'Staff Senior' then raise exception 'UJI GAGAL: staf tidak ikut Bioku'; end if;
  if (select status || '|' || jabatan from cuti_staf.staf_web where no_karyawan = 'S1') <> 'Non Aktif|Kepala Seksi' then
    raise exception 'UJI GAGAL: penimpa web tersentuh sinkron';
  end if;

  begin
    insert into cuti_staf.staf_web(no_karyawan, status) values ('S1x', 'Aktif');
    raise exception 'UJI GAGAL: staf_web untuk staf yang tidak ada seharusnya ditolak';
  exception when foreign_key_violation then null;
  end;
  begin
    update cuti_staf.staf_web set status = 'Cuti' where no_karyawan = 'S1';
    raise exception 'UJI GAGAL: status di luar Aktif/Non Aktif seharusnya ditolak';
  exception when check_violation then null;
  end;

  -- pengguna yang tidak terdaftar tidak bisa membaca/menulis
  perform set_config('request.jwt.claims', '{"email":"orang@uji.invalid","role":"authenticated"}', true);
  execute 'set local role authenticated';
  select count(*) into n from cuti_staf.staf_web;
  update cuti_staf.staf_web set jabatan = 'X';
  execute 'reset role';
  if n <> 0 or (select jabatan from cuti_staf.staf_web where no_karyawan = 'S1') <> 'Kepala Seksi' then
    raise exception 'UJI GAGAL: pengguna tak terdaftar bisa membaca/mengubah staf_web';
  end if;
  raise notice 'UJI 007 LULUS';
end $$;
