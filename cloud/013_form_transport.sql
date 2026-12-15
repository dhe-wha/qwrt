-- =============================================================
-- 013 — isian Form Permohonan Transport Cuti (F-TPCT) yang dicetak dari Monitoring Dokumen
-- Jalankan SEKALI di Supabase Dashboard → SQL Editor proyek qwrt, sesudah 012.
--
--   staf.status_pajak   status keluarga (M0..M3, S0) dari karyawan.status_pajak Bioku — diisi sinkron (terima_bpjs)
--   staf.kabupaten      kabupaten staf dari staf_pribadi Bioku — bawaan "Asal Rekrut" di form
--   dokumen_staf.asal_rekrut  Asal Rekrut yang diketik di web (kosong = kabupaten staf)
--   pengaturan tpct_hr_head_nama / tpct_hr_head_jabatan  penanda tangan "Disetujui" Head Office (diisi di Setting)
-- Hanya menyentuh skema cuti_staf. Satu blok DO = satu transaksi.
-- =============================================================
do $m013$
begin
  if to_regclass('cuti_staf.keluarga_web') is null then
    raise exception 'Jalankan 012 dulu. Tidak ada yang diubah.';
  end if;
  if exists (select 1 from information_schema.columns
              where table_schema = 'cuti_staf' and table_name = 'staf' and column_name = 'status_pajak') then
    raise exception '013 sudah pernah dijalankan (staf.status_pajak sudah ada). Tidak ada yang diubah.';
  end if;

  alter table cuti_staf.staf add column status_pajak text, add column kabupaten text;
  alter table cuti_staf.dokumen_staf add column asal_rekrut text;

  insert into cuti_staf.pengaturan(kunci, nilai) values
    ('tpct_hr_head_nama', ''), ('tpct_hr_head_jabatan', 'HR Dept Head')
  on conflict (kunci) do nothing;

  -- terima_bpjs (010) + status pajak & kabupaten. Nama & tanda tangan fungsi tetap: sinkron lama tetap jalan.
  create or replace function cuti_staf.terima_bpjs(p jsonb)
  returns jsonb
  language plpgsql
  set search_path = ''
  as $fn$
  declare v_bpjs int;
  begin
    update cuti_staf.staf s
       set no_bpjs_tk = x.no_bpjs_tk, no_bpjs_kes = x.no_bpjs_kes, no_inhealth = x.no_inhealth,
           status_pajak = nullif(btrim(x.status_pajak), ''), kabupaten = nullif(btrim(x.kabupaten), '')
      from jsonb_to_recordset(coalesce(p->'bpjs', '[]'::jsonb))
             as x(no_karyawan text, no_bpjs_tk text, no_bpjs_kes text, no_inhealth text, status_pajak text, kabupaten text)
     where s.no_karyawan = x.no_karyawan;
    get diagnostics v_bpjs = row_count;

    delete from cuti_staf.keluarga_bioku where true;   -- safeupdate: DELETE lewat API wajib ber-WHERE
    insert into cuti_staf.keluarga_bioku(id, no_karyawan, hubungan, urutan, nama, jk, tgl_lahir, no_bpjs_kes, no_inhealth)
    select x.id, x.no_karyawan, x.hubungan, x.urutan, x.nama, x.jk, x.tgl_lahir, x.no_bpjs_kes, x.no_inhealth
      from jsonb_to_recordset(coalesce(p->'keluarga', '[]'::jsonb)) as x(id bigint, no_karyawan text, hubungan text, urutan int,
             nama text, jk text, tgl_lahir date, no_bpjs_kes text, no_inhealth text)
     where exists (select 1 from cuti_staf.staf s where s.no_karyawan = x.no_karyawan);

    return jsonb_build_object('bpjs', v_bpjs, 'keluarga', (select count(*) from cuti_staf.keluarga_bioku));
  end
  $fn$;
  revoke all on function cuti_staf.terima_bpjs(jsonb) from public, anon, authenticated;
  grant execute on function cuti_staf.terima_bpjs(jsonb) to service_role;
end
$m013$;

-- SQL Editor tidak menampilkan NOTICE; baris ini hanya tercapai bila blok di atas berhasil.
select '013 OK' as hasil,
       (select count(*) from cuti_staf.pengaturan where kunci like 'tpct_hr_head_%') as kunci_setting,
       exists (select 1 from information_schema.columns where table_schema = 'cuti_staf'
                  and table_name = 'dokumen_staf' and column_name = 'asal_rekrut') as asal_rekrut_ada;
