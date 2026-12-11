-- Uji 011: nomor BPJS di staf_web menimpa, tidak tersentuh sinkron/terima_bpjs.
\set ON_ERROR_STOP on
do $$
declare v jsonb;
begin
  v := cuti_staf.terima_sinkron('{"tipe_cuti":[],"saldo":[],"periode":[],"riwayat":[],"perusahaan":[],"penandatangan":[],
    "staf":[{"no_karyawan":"S1","nama":"Ani","status":"Aktif","kunci":"KA"}]}'::jsonb);
  v := cuti_staf.terima_bpjs('{"bpjs":[{"no_karyawan":"S1","no_bpjs_tk":"11111111111","no_bpjs_kes":null,"no_inhealth":null}],"keluarga":[]}'::jsonb);
  insert into cuti_staf.staf_web(no_karyawan, no_bpjs_kes, no_inhealth) values ('S1', '0001234567890', '9988776655');

  v := cuti_staf.terima_bpjs('{"bpjs":[{"no_karyawan":"S1","no_bpjs_tk":"22222222222","no_bpjs_kes":null,"no_inhealth":null}],"keluarga":[]}'::jsonb);
  v := cuti_staf.terima_sinkron('{"tipe_cuti":[],"saldo":[],"periode":[],"riwayat":[],"perusahaan":[],"penandatangan":[],
    "staf":[{"no_karyawan":"S1","nama":"Ani","status":"Aktif","kunci":"KA"}]}'::jsonb);
  if (select no_bpjs_kes || '|' || no_inhealth from cuti_staf.staf_web where no_karyawan = 'S1') is distinct from '0001234567890|9988776655' then
    raise exception 'UJI GAGAL: penimpa BPJS tersentuh sinkron';
  end if;
  if (select no_bpjs_tk from cuti_staf.staf where no_karyawan = 'S1') is distinct from '22222222222' then
    raise exception 'UJI GAGAL: terima_bpjs harus tetap memperbarui staf';
  end if;
end $$;
select 'UJI 011 LULUS';
