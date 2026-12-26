-- Uji 017: pengguna terdaftar bisa menambah staf bertanda ditambah_pada; tidak bisa mengubah/menambah tanpa tanda;
-- pengguna tak terdaftar ditolak; sinkron Bioku untuk nomor yang sama menimpa baris dan tanda web hilang.
\set ON_ERROR_STOP on
do $$
declare v jsonb; t timestamptz := '2026-12-26 10:00+08'; n int;
begin
  v := cuti_staf.terima_sinkron('{"tipe_cuti":[],"saldo":[],"periode":[],"riwayat":[],"perusahaan":[],"penandatangan":[],
    "staf":[{"no_karyawan":"S1","nama":"Ani","status":"Aktif","kunci":"KA"}]}'::jsonb);
  insert into cuti_staf.pengguna(email) values ('dedi@uji.invalid');

  perform set_config('request.jwt.claims', '{"email":"dedi@uji.invalid","role":"authenticated"}', true);
  execute 'set local role authenticated';
  insert into cuti_staf.staf(no_karyawan, nama, perusahaan, status, jk, tgl_join, ditambah_pada, disinkron_pada)
    values ('W1', 'Budi', 'BJA', 'Aktif', 'Laki-laki', '2026-12-01', t, t);
  begin
    insert into cuti_staf.staf(no_karyawan, nama, status) values ('W2', 'Cici', 'Aktif');
    raise exception 'UJI GAGAL: tambah staf tanpa tanda web seharusnya ditolak';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into cuti_staf.staf(no_karyawan, nama, status, kunci, ditambah_pada, disinkron_pada) values ('W3', 'Dodi', 'Aktif', 'KA', t, t);
    raise exception 'UJI GAGAL: kolom kunci seharusnya tidak boleh diisi web';
  exception when insufficient_privilege then null;
  end;
  begin
    update cuti_staf.staf set nama = 'X' where no_karyawan = 'S1';
    raise exception 'UJI GAGAL: web seharusnya tidak bisa mengubah staf';
  exception when insufficient_privilege then null;
  end;
  execute 'reset role';

  perform set_config('request.jwt.claims', '{"email":"orang@uji.invalid","role":"authenticated"}', true);
  execute 'set local role authenticated';
  begin
    insert into cuti_staf.staf(no_karyawan, nama, status, ditambah_pada, disinkron_pada) values ('W4', 'Eko', 'Aktif', t, t);
    raise exception 'UJI GAGAL: pengguna tak terdaftar bisa menambah staf';
  exception when insufficient_privilege then null;
  end;
  execute 'reset role';

  select count(*) into n from cuti_staf.staf;
  if n <> 2 then raise exception 'UJI GAGAL: jumlah staf % (harus 2)', n; end if;

  -- Bioku belakangan punya nomor W1: data Bioku menang, tanda web hilang (disinkron_pada > ditambah_pada)
  v := cuti_staf.terima_sinkron('{"tipe_cuti":[],"saldo":[],"periode":[],"riwayat":[],"perusahaan":[],"penandatangan":[],
    "staf":[{"no_karyawan":"W1","nama":"Budi Santoso","status":"Aktif","kunci":"KB"}]}'::jsonb);
  if (select nama from cuti_staf.staf where no_karyawan = 'W1') <> 'Budi Santoso'
     or (select disinkron_pada = ditambah_pada from cuti_staf.staf where no_karyawan = 'W1') then
    raise exception 'UJI GAGAL: sinkron tidak menimpa staf tambahan web';
  end if;
  raise notice 'UJI 017 LULUS';
end $$;
