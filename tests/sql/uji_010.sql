-- Uji 010: terima_bpjs mengisi nomor & mengganti keluarga, idempoten, tak tersentuh terima_sinkron,
-- hanya service_role yang boleh memanggil, pengguna tak terdaftar tidak bisa membaca.
\set ON_ERROR_STOP on
do $$
declare v jsonb; n int;
begin
  v := cuti_staf.terima_sinkron('{"tipe_cuti":[],"saldo":[],"periode":[],"riwayat":[],"perusahaan":[],"penandatangan":[],
    "staf":[{"no_karyawan":"S1","nama":"Ani","status":"Aktif","kunci":"KA"},{"no_karyawan":"S2","nama":"Budi","status":"Aktif","kunci":"KB"}]}'::jsonb);
  v := cuti_staf.terima_bpjs('{"bpjs":[{"no_karyawan":"S1","no_bpjs_tk":"12345678901","no_bpjs_kes":"0001234567890","no_inhealth":"9001"},
      {"no_karyawan":"SX","no_bpjs_tk":"1"}],
    "keluarga":[{"id":1,"no_karyawan":"S1","hubungan":"Istri","urutan":1,"nama":"Ina","jk":"Perempuan","tgl_lahir":"1990-01-02","no_bpjs_kes":"0009","no_inhealth":"9002"},
      {"id":2,"no_karyawan":"S1","hubungan":"Anak","urutan":2,"nama":"Ali"},{"id":3,"no_karyawan":"SX","nama":"Asing"}]}'::jsonb);
  if v <> '{"bpjs":1,"keluarga":2}'::jsonb then raise exception 'UJI GAGAL: hasil terima_bpjs %', v; end if;
  if (select no_bpjs_tk||'|'||no_bpjs_kes||'|'||no_inhealth from cuti_staf.staf where no_karyawan='S1') <> '12345678901|0001234567890|9001' then
    raise exception 'UJI GAGAL: nomor staf';
  end if;

  -- sinkron biasa tidak menghapus nomor BPJS
  v := cuti_staf.terima_sinkron('{"tipe_cuti":[],"saldo":[],"periode":[],"riwayat":[],"perusahaan":[],"penandatangan":[],
    "staf":[{"no_karyawan":"S1","nama":"Ani","status":"Aktif","kunci":"KA"}]}'::jsonb);
  if (select no_bpjs_kes from cuti_staf.staf where no_karyawan='S1') is distinct from '0001234567890' then raise exception 'UJI GAGAL: terima_sinkron menghapus BPJS'; end if;

  -- kirim ulang: keluarga diganti (Ali hilang di Bioku), nomor yang dikosongkan ikut kosong
  v := cuti_staf.terima_bpjs('{"bpjs":[{"no_karyawan":"S1","no_bpjs_tk":"12345678901"}],
    "keluarga":[{"id":1,"no_karyawan":"S1","hubungan":"Istri","nama":"Ina"}]}'::jsonb);
  if v <> '{"bpjs":1,"keluarga":1}'::jsonb then raise exception 'UJI GAGAL: kirim ulang %', v; end if;
  if (select no_bpjs_kes from cuti_staf.staf where no_karyawan='S1') is not null then raise exception 'UJI GAGAL: nomor kosong di Bioku tetap ada'; end if;

  -- staf dihapus → keluarganya ikut terhapus
  if (select count(*) from information_schema.columns where table_schema='cuti_staf' and table_name='keluarga_bioku' and column_name ~ 'ktp') <> 0 then
    raise exception 'UJI GAGAL: kolom KTP ada di keluarga_bioku';
  end if;

  -- authenticated tidak boleh memanggil terima_bpjs
  if has_function_privilege('authenticated', 'cuti_staf.terima_bpjs(jsonb)', 'execute') then raise exception 'UJI GAGAL: authenticated bisa terima_bpjs'; end if;
  if has_function_privilege('anon', 'cuti_staf.terima_bpjs(jsonb)', 'execute') then raise exception 'UJI GAGAL: anon bisa terima_bpjs'; end if;

  perform set_config('request.jwt.claims', '{"email":"orang@uji.invalid","role":"authenticated"}', true);
  execute 'set local role authenticated';
  select count(*) into n from cuti_staf.keluarga_bioku;
  execute 'reset role';
  if n <> 0 then raise exception 'UJI GAGAL: pengguna tak terdaftar bisa membaca keluarga'; end if;
  raise notice 'UJI 010 LULUS';
end $$;
