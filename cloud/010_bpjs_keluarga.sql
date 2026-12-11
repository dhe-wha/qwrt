-- =============================================================
-- 010 — nomor BPJS TK, BPJS Kesehatan, Mandiri Inhealth staf + data keluarga (dari Bioku)
-- Jalankan SEKALI di Supabase Dashboard → SQL Editor proyek qwrt, sesudah 009.
--
-- staf: tambah no_bpjs_tk, no_bpjs_kes, no_inhealth (diisi sinkron).
-- keluarga_bioku: salinan staf_keluarga Bioku (hubungan, nama, JK, tgl lahir, no BPJS Kes, no Inhealth);
--   No KTP keluarga TIDAK disalin. Hanya bisa dibaca dari web; sinkron mengganti isinya setiap kali.
-- terima_bpjs(p): dipanggil sinkron-staf.sh sesudah terima_sinkron (service_role saja).
-- Hanya menyentuh skema cuti_staf. Satu blok DO = satu transaksi.
-- =============================================================
do $m010$
begin
  if to_regclass('cuti_staf.hak_dokumen') is null then
    raise exception 'Jalankan 009 dulu. Tidak ada yang diubah.';
  end if;
  if to_regclass('cuti_staf.keluarga_bioku') is not null then
    raise exception '010 sudah pernah dijalankan (keluarga_bioku sudah ada). Tidak ada yang diubah.';
  end if;

  alter table cuti_staf.staf add column no_bpjs_tk text, add column no_bpjs_kes text, add column no_inhealth text;

  create table cuti_staf.keluarga_bioku (
    id           bigint primary key,          -- id staf_keluarga di Bioku
    no_karyawan  text not null references cuti_staf.staf(no_karyawan) on delete cascade,
    hubungan     text,
    urutan       integer,
    nama         text,
    jk           text,
    tgl_lahir    date,
    no_bpjs_kes  text,
    no_inhealth  text
  );
  create index keluarga_bioku_no_idx on cuti_staf.keluarga_bioku(no_karyawan);

  alter table cuti_staf.keluarga_bioku enable row level security;
  create policy keluarga_baca on cuti_staf.keluarga_bioku for select to authenticated using (cuti_staf.boleh());
  revoke all on cuti_staf.keluarga_bioku from public, anon;
  grant select on cuti_staf.keluarga_bioku to authenticated;
  grant all on cuti_staf.keluarga_bioku to service_role;

  create function cuti_staf.terima_bpjs(p jsonb)
  returns jsonb
  language plpgsql
  set search_path = ''
  as $fn$
  declare v_bpjs int;
  begin
    update cuti_staf.staf s
       set no_bpjs_tk = x.no_bpjs_tk, no_bpjs_kes = x.no_bpjs_kes, no_inhealth = x.no_inhealth
      from jsonb_to_recordset(coalesce(p->'bpjs', '[]'::jsonb)) as x(no_karyawan text, no_bpjs_tk text, no_bpjs_kes text, no_inhealth text)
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
$m010$;

-- SQL Editor tidak menampilkan NOTICE; baris ini hanya tercapai bila blok di atas berhasil.
select '010 OK' as hasil, to_regclass('cuti_staf.keluarga_bioku') is not null as keluarga_ada;
