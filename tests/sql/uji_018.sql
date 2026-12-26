-- Uji 018: staf_web.tgl_diangkat tidak disentuh sinkron; Tambah staf boleh mengisi tgl_diangkat.
\set ON_ERROR_STOP on
do $$
declare v jsonb; t timestamptz := '2026-12-26 10:00+08';
begin
  v := cuti_staf.terima_sinkron('{"tipe_cuti":[],"saldo":[],"periode":[],"riwayat":[],"perusahaan":[],"penandatangan":[],
    "staf":[{"no_karyawan":"S1","nama":"Ani","status":"Aktif","kunci":"KA","tgl_join":"2015-03-01","tgl_diangkat":"2020-01-01"}]}'::jsonb);
  insert into cuti_staf.staf_web(no_karyawan, tgl_diangkat) values ('S1', '2021-06-01');
  v := cuti_staf.terima_sinkron('{"tipe_cuti":[],"saldo":[],"periode":[],"riwayat":[],"perusahaan":[],"penandatangan":[],
    "staf":[{"no_karyawan":"S1","nama":"Ani","status":"Aktif","kunci":"KA","tgl_join":"2015-03-01","tgl_diangkat":"2020-01-01"}]}'::jsonb);
  if (select tgl_diangkat from cuti_staf.staf_web where no_karyawan = 'S1') <> '2021-06-01' then
    raise exception 'UJI GAGAL: sinkron menyentuh tgl_diangkat web';
  end if;

  insert into cuti_staf.pengguna(email) values ('dedi@uji.invalid');
  perform set_config('request.jwt.claims', '{"email":"dedi@uji.invalid","role":"authenticated"}', true);
  execute 'set local role authenticated';
  insert into cuti_staf.staf(no_karyawan, nama, status, tgl_join, tgl_diangkat, ditambah_pada, disinkron_pada)
    values ('W1', 'Budi', 'Aktif', '2018-01-01', '2026-12-01', t, t);
  execute 'reset role';
  if (select tgl_diangkat from cuti_staf.staf where no_karyawan = 'W1') <> '2026-12-01' then
    raise exception 'UJI GAGAL: tgl_diangkat staf tambahan tidak tersimpan';
  end if;
  raise notice 'UJI 018 LULUS';
end $$;
