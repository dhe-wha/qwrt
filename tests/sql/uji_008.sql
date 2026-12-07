-- Uji 008: impor idempoten, tidak menimpa ubahan web, staf tak dikenal dilewati, akses dibatasi.
\set ON_ERROR_STOP on
do $$
declare v jsonb; n int;
begin
  v := cuti_staf.terima_sinkron('{"tipe_cuti":[],"saldo":[],"periode":[],"riwayat":[],"perusahaan":[],"penandatangan":[],
    "staf":[{"no_karyawan":"S1","nama":"Ani","status":"Aktif","kunci":"KA"}]}'::jsonb);
  v := cuti_staf.terima_dokumen('{"dokumen":[
    {"bioku_id":11,"jenis":"F-TPCT","no_karyawan":"S1","nomor_surat":"001/F-TPCT","tgl_dibuat":"2026-01-02","tgl_kirim":"2026-01-05","transportasi":"Darat"},
    {"bioku_id":12,"jenis":"F-TSRS","no_karyawan":"S1","spk_mulai":"2026-01-01","spk_sampai":"2026-12-31"},
    {"bioku_id":13,"jenis":"F-KCPK","no_karyawan":"TIDAK-ADA"}]}'::jsonb);
  if (v->>'baru')::int <> 2 or (v->>'dikirim')::int <> 3 then raise exception 'UJI GAGAL: impor pertama %', v; end if;

  update cuti_staf.dokumen_staf set keterangan = 'diubah di web' where bioku_id = 11;
  v := cuti_staf.terima_dokumen('{"dokumen":[{"bioku_id":11,"jenis":"F-TPCT","no_karyawan":"S1","keterangan":"dari Bioku"}]}'::jsonb);
  if (v->>'baru')::int <> 0 then raise exception 'UJI GAGAL: impor ulang menambah baris %', v; end if;
  if (select keterangan from cuti_staf.dokumen_staf where bioku_id = 11) <> 'diubah di web' then
    raise exception 'UJI GAGAL: impor ulang menimpa ubahan web';
  end if;

  begin
    insert into cuti_staf.dokumen_staf(jenis, no_karyawan) values ('X', 'S1');
    raise exception 'UJI GAGAL: jenis tak dikenal seharusnya ditolak';
  exception when check_violation then null;
  end;
  begin
    insert into cuti_staf.dokumen_staf(jenis, no_karyawan, spk_mulai, spk_sampai) values ('F-TSRS', 'S1', '2026-05-01', '2026-04-01');
    raise exception 'UJI GAGAL: periode SPK terbalik seharusnya ditolak';
  exception when check_violation then null;
  end;

  if has_function_privilege('authenticated', 'cuti_staf.terima_dokumen(jsonb)', 'execute') then
    raise exception 'UJI GAGAL: terima_dokumen bisa dipanggil pengguna login';
  end if;
  perform set_config('request.jwt.claims', '{"email":"orang@uji.invalid","role":"authenticated"}', true);
  execute 'set local role authenticated';
  select count(*) into n from cuti_staf.dokumen_staf;
  execute 'reset role';
  if n <> 0 then raise exception 'UJI GAGAL: pengguna tak terdaftar melihat dokumen'; end if;
  raise notice 'UJI 008 LULUS';
end $$;
