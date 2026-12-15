-- Uji 015: staf_web.status_keluarga bisa diisi & tidak disentuh sinkron.
\set ON_ERROR_STOP on
do $$
declare v jsonb;
begin
  v := cuti_staf.terima_sinkron('{"tipe_cuti":[],"saldo":[],"periode":[],"riwayat":[],"perusahaan":[],"penandatangan":[],
    "staf":[{"no_karyawan":"S1","nama":"Ani","status":"Aktif","kunci":"KA"}]}'::jsonb);
  insert into cuti_staf.staf_web(no_karyawan, status_keluarga) values ('S1', 'K3')
    on conflict (no_karyawan) do update set status_keluarga = excluded.status_keluarga;
  v := cuti_staf.terima_bpjs('{"bpjs":[{"no_karyawan":"S1","status_pajak":"S0"}],"keluarga":[]}'::jsonb);
  v := cuti_staf.terima_sinkron('{"tipe_cuti":[],"saldo":[],"periode":[],"riwayat":[],"perusahaan":[],"penandatangan":[],
    "staf":[{"no_karyawan":"S1","nama":"Ani","status":"Aktif","kunci":"KA"}]}'::jsonb);
  if (select status_keluarga from cuti_staf.staf_web where no_karyawan = 'S1') is distinct from 'K3' then
    raise exception 'UJI GAGAL: sinkron menyentuh status keluarga';
  end if;
  raise notice 'UJI 015 LULUS';
end $$;
