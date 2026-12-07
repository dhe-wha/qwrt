-- =============================================================
-- 008 — Monitoring Dokumen staf: Transport Cuti, Kompensasi Cuti Panjang, Sewa Rumah
-- Jalankan SEKALI di Supabase Dashboard → SQL Editor proyek qwrt, sesudah 007.
--
-- dokumen_staf menyimpan data monitoring (tanpa berkas PDF). Data lama diimpor SEKALI dari Bioku
-- (nomor_surat bertipe F-TPCT / F-KCPK / F-TSRS milik staf) lewat sinkron/impor-dokumen.sh;
-- sesudahnya dicatat di web. Status tidak disimpan: Dibuat bila tanggal kirim/ajukan kosong,
-- Dikirim (F-TPCT) / Diajukan (F-KCPK, F-TSRS) bila sudah terisi.
-- Hanya menyentuh skema cuti_staf. Satu blok DO = satu transaksi.
-- =============================================================
do $m008$
begin
  if to_regclass('cuti_staf.staf_web') is null then
    raise exception 'Jalankan 007 dulu. Tidak ada yang diubah.';
  end if;
  if to_regclass('cuti_staf.dokumen_staf') is not null then
    raise exception '008 sudah pernah dijalankan (dokumen_staf sudah ada). Tidak ada yang diubah.';
  end if;

  create table cuti_staf.dokumen_staf (
    id             bigint generated always as identity primary key,
    jenis          text not null check (jenis in ('F-TPCT', 'F-KCPK', 'F-TSRS')),
    no_karyawan    text not null references cuti_staf.staf(no_karyawan) on delete restrict,
    nomor_surat    text,
    tanggal_surat  date,
    keterangan     text,
    tgl_dibuat     date,
    tgl_kirim      date,       -- F-TPCT: tanggal dikirim; F-KCPK & F-TSRS: tanggal diajukan
    transportasi   text,
    penginapan     text,
    spk_mulai      date,       -- F-TSRS
    spk_sampai     date,
    sewa_dari      date,       -- F-TSRS
    sewa_sampai    date,
    bioku_id       bigint unique,   -- id nomor_surat Bioku untuk baris hasil impor; null = dicatat di web
    dibuat_pada    timestamptz not null default now(),
    diubah_pada    timestamptz,
    constraint dokumen_spk_urut  check (spk_sampai is null or spk_mulai is null or spk_sampai >= spk_mulai),
    constraint dokumen_sewa_urut check (sewa_sampai is null or sewa_dari is null or sewa_sampai >= sewa_dari)
  );
  create index dokumen_staf_kry_idx on cuti_staf.dokumen_staf(no_karyawan);

  alter table cuti_staf.dokumen_staf enable row level security;
  create policy dokumen_semua on cuti_staf.dokumen_staf for all to authenticated
    using (cuti_staf.boleh()) with check (cuti_staf.boleh());
  revoke all on cuti_staf.dokumen_staf from public, anon;
  grant select, insert, update, delete on cuti_staf.dokumen_staf to authenticated;
  grant all on cuti_staf.dokumen_staf to service_role;

  -- Impor dari Bioku (service_role). Baris yang sudah pernah diimpor TIDAK ditimpa (bisa sudah diubah di web);
  -- staf yang belum ada di cuti_staf.staf dilewati. Mengembalikan jumlah baru / dilewati / total.
  create function cuti_staf.terima_dokumen(p jsonb)
  returns jsonb
  language plpgsql
  set search_path = ''
  as $fn$
  declare v_baru int; v_kirim int;
  begin
    select jsonb_array_length(coalesce(p->'dokumen', '[]'::jsonb)) into v_kirim;
    with masuk as (
      insert into cuti_staf.dokumen_staf(jenis, no_karyawan, nomor_surat, tanggal_surat, keterangan, tgl_dibuat, tgl_kirim,
                                         transportasi, penginapan, spk_mulai, spk_sampai, sewa_dari, sewa_sampai, bioku_id)
      select x.jenis, x.no_karyawan, x.nomor_surat, x.tanggal_surat, x.keterangan, x.tgl_dibuat, x.tgl_kirim,
             x.transportasi, x.penginapan, x.spk_mulai, x.spk_sampai, x.sewa_dari, x.sewa_sampai, x.bioku_id
        from jsonb_to_recordset(coalesce(p->'dokumen', '[]'::jsonb)) as x(jenis text, no_karyawan text, nomor_surat text,
               tanggal_surat date, keterangan text, tgl_dibuat date, tgl_kirim date, transportasi text, penginapan text,
               spk_mulai date, spk_sampai date, sewa_dari date, sewa_sampai date, bioku_id bigint)
       where exists (select 1 from cuti_staf.staf s where s.no_karyawan = x.no_karyawan)
      on conflict (bioku_id) do nothing
      returning 1)
    select count(*) into v_baru from masuk;
    return jsonb_build_object('baru', v_baru, 'dikirim', v_kirim,
      'total_impor', (select count(*) from cuti_staf.dokumen_staf where bioku_id is not null));
  end
  $fn$;
  revoke all on function cuti_staf.terima_dokumen(jsonb) from public, anon, authenticated;
  grant execute on function cuti_staf.terima_dokumen(jsonb) to service_role;
end
$m008$;

-- SQL Editor tidak menampilkan NOTICE; baris ini hanya tercapai bila blok di atas berhasil.
select '008 OK' as hasil, to_regclass('cuti_staf.dokumen_staf') is not null as dokumen_staf_ada;
