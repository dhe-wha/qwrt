-- Uji 016: keluarga_web.kuliah bisa diisi (penimpa Bioku & anggota baru) & tidak disentuh sinkron.
\set ON_ERROR_STOP on
do $$
declare v jsonb;
begin
  v := cuti_staf.terima_sinkron('{"tipe_cuti":[],"saldo":[],"periode":[],"riwayat":[],"perusahaan":[],"penandatangan":[],
    "staf":[{"no_karyawan":"S1","nama":"Ani","status":"Aktif","kunci":"KA"}]}'::jsonb);
  insert into cuti_staf.keluarga_web(no_karyawan, bioku_id, hubungan, nama, kuliah) values ('S1', 77, 'Anak', 'Bima', true);
  insert into cuti_staf.keluarga_web(no_karyawan, hubungan, nama, kuliah) values ('S1', 'Anak', 'Cici', null);
  v := cuti_staf.terima_bpjs('{"bpjs":[],"keluarga":[{"id":77,"no_karyawan":"S1","hubungan":"Anak","nama":"Bima"}]}'::jsonb);
  if (select kuliah from cuti_staf.keluarga_web where bioku_id = 77) is not true then
    raise exception 'UJI GAGAL: sinkron menyentuh tanda kuliah';
  end if;
  raise notice 'UJI 016 LULUS';
end $$;
