-- Uji 006: nama/jabatan pengguna & penandatangan dari Bioku, pengguna hanya bisa membaca barisnya sendiri.
\set ON_ERROR_STOP on
do $$
declare v jsonb; n int; t text;
begin
  insert into cuti_staf.pengguna(email) values ('dedi@uji.invalid'), ('lain@uji.invalid');
  v := cuti_staf.terima_sinkron('{
    "tipe_cuti":[], "staf":[], "saldo":[], "periode":[], "riwayat":[],
    "perusahaan":[{"kode":"BJA","nama":"Biomasa Jaya Abadi"}],
    "penandatangan":[{"perusahaan":"BJA","level":"HR-GA","nama":"Dedi Wahyudi","jabatan":"Askep HRGA"}],
    "pengguna":[{"email":"DEDI@uji.invalid","nama":"Dedi Wahyudi","jabatan":"HR-GA Officer"},
                {"email":"tidak-terdaftar@uji.invalid","nama":"X","jabatan":"Y"}]
  }'::jsonb);
  select jabatan into t from cuti_staf.penandatangan where perusahaan = 'BJA' and level = 'HR-GA';
  if t is distinct from 'Askep HRGA' then raise exception 'UJI GAGAL: jabatan penandatangan %', t; end if;
  select nama || '|' || jabatan into t from cuti_staf.pengguna where email = 'dedi@uji.invalid';
  if t is distinct from 'Dedi Wahyudi|HR-GA Officer' then raise exception 'UJI GAGAL: pengguna %', t; end if;
  if (select count(*) from cuti_staf.pengguna) <> 2 then raise exception 'UJI GAGAL: sinkron tidak boleh menambah pengguna'; end if;

  -- pengguna login hanya melihat barisnya sendiri
  perform set_config('request.jwt.claims', '{"email":"dedi@uji.invalid","role":"authenticated"}', true);
  execute 'set local role authenticated';
  select count(*) into n from cuti_staf.pengguna;
  select nama into t from cuti_staf.pengguna;
  execute 'reset role';
  if n <> 1 or t <> 'Dedi Wahyudi' then raise exception 'UJI GAGAL: pengguna melihat % baris (%)', n, t; end if;

  -- sinkron tanpa kunci "pengguna" (skrip lama) tidak boleh menghapus nama yang sudah ada
  v := cuti_staf.terima_sinkron('{"tipe_cuti":[],"staf":[],"saldo":[],"periode":[],"riwayat":[],"perusahaan":[],"penandatangan":[]}'::jsonb);
  if (select nama from cuti_staf.pengguna where email = 'dedi@uji.invalid') is distinct from 'Dedi Wahyudi' then
    raise exception 'UJI GAGAL: nama pengguna hilang saat paket tanpa pengguna';
  end if;
  raise notice 'UJI 006 LULUS';
end $$;
