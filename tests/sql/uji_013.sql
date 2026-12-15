-- Uji 013: terima_bpjs mengisi status pajak & kabupaten, sinkron biasa tidak menghapusnya,
-- kolom & kunci Setting ada, hak panggil tetap hanya service_role, gerbang menolak dijalankan ulang.
\set ON_ERROR_STOP on
do $$
declare v jsonb;
begin
  v := cuti_staf.terima_sinkron('{"tipe_cuti":[],"saldo":[],"periode":[],"riwayat":[],"perusahaan":[],"penandatangan":[],
    "staf":[{"no_karyawan":"S1","nama":"Ani","status":"Aktif","kunci":"KA"},{"no_karyawan":"S2","nama":"Budi","status":"Aktif","kunci":"KB"}]}'::jsonb);
  v := cuti_staf.terima_bpjs('{"bpjs":[{"no_karyawan":"S1","status_pajak":"M1","kabupaten":"Gorontalo"},
      {"no_karyawan":"S2","status_pajak":" ","kabupaten":null}],"keluarga":[]}'::jsonb);
  if v <> '{"bpjs":2,"keluarga":0}'::jsonb then raise exception 'UJI GAGAL: hasil terima_bpjs %', v; end if;
  if (select status_pajak||'|'||kabupaten from cuti_staf.staf where no_karyawan='S1') is distinct from 'M1|Gorontalo' then
    raise exception 'UJI GAGAL: status pajak / kabupaten S1';
  end if;
  if (select status_pajak from cuti_staf.staf where no_karyawan='S2') is not null then raise exception 'UJI GAGAL: spasi jadi status pajak'; end if;

  -- paket lama (tanpa status_pajak) tetap diterima
  v := cuti_staf.terima_bpjs('{"bpjs":[{"no_karyawan":"S1","no_bpjs_tk":"12345678901"}],"keluarga":[]}'::jsonb);
  if v <> '{"bpjs":1,"keluarga":0}'::jsonb then raise exception 'UJI GAGAL: paket lama %', v; end if;

  -- sinkron biasa tidak menyentuh status pajak
  v := cuti_staf.terima_bpjs('{"bpjs":[{"no_karyawan":"S1","status_pajak":"M2","kabupaten":"Pohuwato"}],"keluarga":[]}'::jsonb);
  v := cuti_staf.terima_sinkron('{"tipe_cuti":[],"saldo":[],"periode":[],"riwayat":[],"perusahaan":[],"penandatangan":[],
    "staf":[{"no_karyawan":"S1","nama":"Ani","status":"Aktif","kunci":"KA"}]}'::jsonb);
  if (select status_pajak from cuti_staf.staf where no_karyawan='S1') is distinct from 'M2' then raise exception 'UJI GAGAL: terima_sinkron menghapus status pajak'; end if;

  insert into cuti_staf.dokumen_staf(jenis, no_karyawan, nomor_surat, asal_rekrut) values ('F-TPCT', 'S1', '1/BJA/TPCT', 'Gorontalo');
  if (select count(*) from cuti_staf.pengaturan where kunci in ('tpct_hr_head_nama', 'tpct_hr_head_jabatan')) <> 2 then
    raise exception 'UJI GAGAL: kunci Setting HR Dept Head';
  end if;

  if has_function_privilege('authenticated', 'cuti_staf.terima_bpjs(jsonb)', 'execute') then raise exception 'UJI GAGAL: authenticated bisa terima_bpjs'; end if;
  if has_function_privilege('anon', 'cuti_staf.terima_bpjs(jsonb)', 'execute') then raise exception 'UJI GAGAL: anon bisa terima_bpjs'; end if;
  raise notice 'UJI 013 LULUS';
end $$;
