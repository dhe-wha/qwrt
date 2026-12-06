-- Uji cuti_staf.terima_sinkron: tabel salinan diganti (baris yang hilang di Bioku ikut hilang),
-- data web tidak tersentuh. Hanya untuk database uji sementara.
\set ON_ERROR_STOP on
do $$
declare v jsonb; n int; v_web bigint;
begin
  v := cuti_staf.terima_sinkron('{
    "tipe_cuti":[{"kode":"CT","nama":"CT - CUTI TAHUNAN"},{"kode":"CP","nama":"CP - CUTI PERJALANAN","berlaku_untuk":"Staf"}],
    "staf":[{"no_karyawan":"A1","nama":"Ani","status":"Aktif","kunci":"KA","atasan_1_nama":"budi santoso"},
            {"no_karyawan":"A2","nama":"Beni","status":"Aktif","kunci":"KB"}],
    "saldo":[{"no_karyawan":"A1","hak":12,"terpakai":2,"sisa":10}],
    "perusahaan":[{"kode":"BJA","nama":"Biomasa Jaya Abadi"}],
    "penandatangan":[{"perusahaan":"BJA","level":"Direktur","nama":"Iskandar"}],
    "periode":[{"id":1,"kunci":"KA","no_karyawan":"A1","tipe_cuti":"CT","periode":1,"jumlah":12,"awal":"2025-01-01","akhir":"2025-12-31","tgl_hangus":"2027-12-31"},
               {"id":2,"kunci":"KA","no_karyawan":"N1","tipe_cuti":"CT","periode":0,"jumlah":12,"awal":"2024-01-01","akhir":"2024-12-31","tgl_hangus":"2026-12-31"}],
    "riwayat":[{"id":10,"kunci":"KA","no_karyawan":"N1","kode_tipe":"CT","mulai":"2026-02-02","sampai":"2026-02-03","jumlah_hari":2,"tgl_pengajuan":"2026-02-01","status":"riwayat","tanggal_cuti":["2026-02-02","2026-02-03"]}]
  }'::jsonb);
  if v->>'periode' <> '2' or v->>'riwayat' <> '1' or v->>'staf' <> '2' then
    raise exception 'UJI GAGAL: hitungan sinkron pertama %', v;
  end if;

  -- data web
  insert into cuti_staf.pengajuan_cuti(no_karyawan, type_cuti, mulai, sampai, jumlah_hari, tanggal_cuti)
    values ('A1', 'CT', '2026-03-02', '2026-03-02', 1, '["2026-03-02"]') returning id into v_web;
  insert into cuti_staf.periode_web(kunci, tipe_cuti, jumlah, awal, akhir) values ('KA', 'CT', 3, '2026-01-01', '2026-01-31');

  -- sinkron kedua: periode id 2 dan riwayat id 10 hilang di Bioku; staf A2 hilang dari Bioku
  v := cuti_staf.terima_sinkron('{
    "tipe_cuti":[{"kode":"CT","nama":"CT - CUTI TAHUNAN"}],
    "staf":[{"no_karyawan":"A1","nama":"Ani P","status":"Aktif","kunci":"KA"}],
    "saldo":[], "perusahaan":[], "penandatangan":[],
    "periode":[{"id":1,"kunci":"KA","no_karyawan":"A1","tipe_cuti":"CT","periode":1,"jumlah":12,"awal":"2025-01-01","akhir":"2025-12-31","tgl_hangus":"2027-12-31"}],
    "riwayat":[]
  }'::jsonb);
  if (select count(*) from cuti_staf.periode_bioku) <> 1 then raise exception 'UJI GAGAL: periode yang hilang di Bioku masih ada'; end if;
  if (select count(*) from cuti_staf.riwayat_bioku) <> 0 then raise exception 'UJI GAGAL: riwayat yang hilang di Bioku masih ada'; end if;
  if (select count(*) from cuti_staf.staf) <> 2 then raise exception 'UJI GAGAL: staf yang hilang dari Bioku ikut terhapus'; end if;
  if (select nama from cuti_staf.staf where no_karyawan = 'A1') <> 'Ani P' then raise exception 'UJI GAGAL: staf tidak diperbarui'; end if;
  if (select count(*) from cuti_staf.tipe_cuti where kode = 'CP') <> 1 then raise exception 'UJI GAGAL: tipe dirujuk tidak boleh terhapus'; end if;
  if not exists (select 1 from cuti_staf.pengajuan_cuti where id = v_web) then raise exception 'UJI GAGAL: pengajuan web hilang'; end if;
  if (select count(*) from cuti_staf.periode_web where kunci = 'KA') <> 1 then raise exception 'UJI GAGAL: periode web hilang'; end if;
  -- saldo memakai periode bioku 12 + periode web 3 - web 1
  select saldo into n from cuti_staf.saldo_pada('A1', date '2026-06-01', null, 'CT');
  if n <> 14 then raise exception 'UJI GAGAL: saldo sesudah sinkron harus 14, dapat %', n; end if;

  -- hak akses: authenticated tidak boleh memanggil terima_sinkron
  if has_function_privilege('authenticated', 'cuti_staf.terima_sinkron(jsonb)', 'execute')
     or has_function_privilege('anon', 'cuti_staf.terima_sinkron(jsonb)', 'execute') then
    raise exception 'UJI GAGAL: terima_sinkron bisa dipanggil selain service_role';
  end if;
  raise notice 'UJI TERIMA SINKRON LULUS';
end $$;
