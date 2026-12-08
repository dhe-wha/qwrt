-- Uji 009: hak_dokumen bawaan dicentang, tidak tersentuh sinkron, hanya pengguna terdaftar yang bisa menulis.
\set ON_ERROR_STOP on
do $$
declare v jsonb; n int;
begin
  v := cuti_staf.terima_sinkron('{"tipe_cuti":[],"saldo":[],"periode":[],"riwayat":[],"perusahaan":[],"penandatangan":[],
    "staf":[{"no_karyawan":"S1","nama":"Ani","status":"Aktif","kunci":"KA"}]}'::jsonb);
  insert into cuti_staf.hak_dokumen(no_karyawan, tr_ct) values ('S1', false);
  if (select ct_5thn and sewa and not tr_ct from cuti_staf.hak_dokumen where no_karyawan = 'S1') is not true then
    raise exception 'UJI GAGAL: bawaan kolom lain harus true';
  end if;

  v := cuti_staf.terima_sinkron('{"tipe_cuti":[],"saldo":[],"periode":[],"riwayat":[],"perusahaan":[],"penandatangan":[],
    "staf":[{"no_karyawan":"S1","nama":"Ani","status":"Aktif","kunci":"KA"}]}'::jsonb);
  if (select tr_ct from cuti_staf.hak_dokumen where no_karyawan = 'S1') then raise exception 'UJI GAGAL: hak_dokumen tersentuh sinkron'; end if;

  begin
    insert into cuti_staf.hak_dokumen(no_karyawan) values ('S1x');
    raise exception 'UJI GAGAL: staf yang tidak ada seharusnya ditolak';
  exception when foreign_key_violation then null;
  end;
  begin
    update cuti_staf.hak_dokumen set sewa = null where no_karyawan = 'S1';
    raise exception 'UJI GAGAL: null seharusnya ditolak';
  exception when not_null_violation then null;
  end;

  perform set_config('request.jwt.claims', '{"email":"orang@uji.invalid","role":"authenticated"}', true);
  execute 'set local role authenticated';
  select count(*) into n from cuti_staf.hak_dokumen;
  update cuti_staf.hak_dokumen set tr_ct = true;
  execute 'reset role';
  if n <> 0 or (select tr_ct from cuti_staf.hak_dokumen where no_karyawan = 'S1') then
    raise exception 'UJI GAGAL: pengguna tak terdaftar bisa membaca/mengubah hak_dokumen';
  end if;
  raise notice 'UJI 009 LULUS';
end $$;
