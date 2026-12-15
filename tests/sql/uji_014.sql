-- Uji 014: staf_web.asal_rekrut bisa diisi & tidak disentuh sinkron.
\set ON_ERROR_STOP on
do $$
declare v jsonb;
begin
  v := cuti_staf.terima_sinkron('{"tipe_cuti":[],"saldo":[],"periode":[],"riwayat":[],"perusahaan":[],"penandatangan":[],
    "staf":[{"no_karyawan":"S1","nama":"Ani","status":"Aktif","kunci":"KA"}]}'::jsonb);
  insert into cuti_staf.staf_web(no_karyawan, asal_rekrut) values ('S1', 'Medan')
    on conflict (no_karyawan) do update set asal_rekrut = excluded.asal_rekrut;
  v := cuti_staf.terima_bpjs('{"bpjs":[{"no_karyawan":"S1","kabupaten":"Simalungun"}],"keluarga":[]}'::jsonb);
  v := cuti_staf.terima_sinkron('{"tipe_cuti":[],"saldo":[],"periode":[],"riwayat":[],"perusahaan":[],"penandatangan":[],
    "staf":[{"no_karyawan":"S1","nama":"Ani","status":"Aktif","kunci":"KA"}]}'::jsonb);
  if (select asal_rekrut from cuti_staf.staf_web where no_karyawan = 'S1') is distinct from 'Medan' then
    raise exception 'UJI GAGAL: sinkron menyentuh asal rekrut';
  end if;
  if (select kabupaten from cuti_staf.staf where no_karyawan = 'S1') is distinct from 'Simalungun' then
    raise exception 'UJI GAGAL: kabupaten Bioku';
  end if;
  raise notice 'UJI 014 LULUS';
end $$;
