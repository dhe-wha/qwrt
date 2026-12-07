-- =============================================================
-- 006 — nama "Dibuat" dan "Diperiksa" di kaki kartu cuti diambil dari Bioku
-- Jalankan SEKALI di Supabase Dashboard → SQL Editor proyek qwrt, sesudah 005.
--
--  * Diperiksa = approver HR-GA PT staf (nama + jabatan karyawan di Bioku)
--  * Dibuat    = pengguna web yang sedang login: nama + peran dari app_user Bioku (lewat email)
--  * isian di Setting tetap menjadi penimpa bila diisi
-- Hanya menyentuh skema cuti_staf. Satu blok DO = satu transaksi.
-- =============================================================
do $m006$
begin
  if to_regclass('cuti_staf.periode_bioku') is null then
    raise exception 'Jalankan 005 dulu. Tidak ada yang diubah.';
  end if;
  if exists (select 1 from information_schema.columns
              where table_schema = 'cuti_staf' and table_name = 'pengguna' and column_name = 'nama') then
    raise exception '006 sudah pernah dijalankan. Tidak ada yang diubah.';
  end if;

  alter table cuti_staf.pengguna add column nama text, add column jabatan text;
  alter table cuti_staf.penandatangan add column jabatan text;

  -- pengguna login boleh membaca barisnya SENDIRI saja (untuk nama "Dibuat"); tetap tidak bisa menulis
  create policy pengguna_baca_sendiri on cuti_staf.pengguna for select to authenticated
    using (lower(email) = lower(coalesce(
             nullif(current_setting('request.jwt.claim.email', true), ''),
             nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'email')));
  grant select on cuti_staf.pengguna to authenticated;

  create or replace function cuti_staf.terima_sinkron(p jsonb)
  returns jsonb
  language plpgsql
  set search_path = ''
  as $fn$
  begin
    insert into cuti_staf.tipe_cuti(kode, nama, jatah_hari, berlaku_untuk, khusus_jk, aktif, disinkron_pada)
    select x.kode, x.nama, x.jatah_hari, coalesce(x.berlaku_untuk, 'Semua'), x.khusus_jk, coalesce(x.aktif, true), now()
      from jsonb_to_recordset(p->'tipe_cuti') as x(kode text, nama text, jatah_hari int, berlaku_untuk text,
                                                   khusus_jk text, aktif boolean)
    on conflict (kode) do update set nama = excluded.nama, jatah_hari = excluded.jatah_hari,
      berlaku_untuk = excluded.berlaku_untuk, khusus_jk = excluded.khusus_jk, aktif = excluded.aktif,
      disinkron_pada = excluded.disinkron_pada;

    insert into cuti_staf.staf(no_karyawan, nik, nama, perusahaan, departemen, jabatan, tgl_join, status,
                               kunci, jk, bagian_nama, tgl_diangkat, atasan_1_nama, atasan_2_nama,
                               nik_kartu, masuk_kartu, utuh, disinkron_pada)
    select x.no_karyawan, x.nik, x.nama, x.perusahaan, x.departemen, x.jabatan, x.tgl_join, x.status,
           x.kunci, x.jk, x.bagian_nama, x.tgl_diangkat, x.atasan_1_nama, x.atasan_2_nama,
           x.nik_kartu, x.masuk_kartu, coalesce(x.utuh, true), now()
      from jsonb_to_recordset(p->'staf') as x(no_karyawan text, nik text, nama text, perusahaan text,
             departemen text, jabatan text, tgl_join date, status text, kunci text, jk text, bagian_nama text,
             tgl_diangkat date, atasan_1_nama text, atasan_2_nama text, nik_kartu text, masuk_kartu date, utuh boolean)
    on conflict (no_karyawan) do update set nik = excluded.nik, nama = excluded.nama,
      perusahaan = excluded.perusahaan, departemen = excluded.departemen, jabatan = excluded.jabatan,
      tgl_join = excluded.tgl_join, status = excluded.status, kunci = excluded.kunci, jk = excluded.jk,
      bagian_nama = excluded.bagian_nama, tgl_diangkat = excluded.tgl_diangkat,
      atasan_1_nama = excluded.atasan_1_nama, atasan_2_nama = excluded.atasan_2_nama,
      nik_kartu = excluded.nik_kartu, masuk_kartu = excluded.masuk_kartu, utuh = excluded.utuh,
      disinkron_pada = excluded.disinkron_pada;

    insert into cuti_staf.saldo_bioku(no_karyawan, hak, terpakai, sisa, awal_berlaku, hangus_berikutnya, disinkron_pada)
    select x.no_karyawan, coalesce(x.hak, 0), coalesce(x.terpakai, 0), coalesce(x.sisa, 0),
           x.awal_berlaku, x.hangus_berikutnya, now()
      from jsonb_to_recordset(p->'saldo') as x(no_karyawan text, hak int, terpakai int, sisa int,
                                              awal_berlaku date, hangus_berikutnya date)
    on conflict (no_karyawan) do update set hak = excluded.hak, terpakai = excluded.terpakai,
      sisa = excluded.sisa, awal_berlaku = excluded.awal_berlaku,
      hangus_berikutnya = excluded.hangus_berikutnya, disinkron_pada = excluded.disinkron_pada;

    delete from cuti_staf.perusahaan where true;    -- "where true": safeupdate Supabase menolak DELETE tanpa WHERE lewat API
    insert into cuti_staf.perusahaan(kode, nama)
    select x.kode, x.nama from jsonb_to_recordset(p->'perusahaan') as x(kode text, nama text);

    delete from cuti_staf.penandatangan where true;
    insert into cuti_staf.penandatangan(perusahaan, level, nama, jabatan)
    select x.perusahaan, x.level, x.nama, x.jabatan
      from jsonb_to_recordset(p->'penandatangan') as x(perusahaan text, level text, nama text, jabatan text);

    -- nama & peran pengguna web menurut app_user Bioku (dicocokkan lewat email). Hanya MEMPERBARUI
    -- pengguna yang sudah terdaftar; tidak pernah menambah akses. Paket tanpa "pengguna" tidak mengubah apa pun.
    if p ? 'pengguna' then
      update cuti_staf.pengguna u set nama = x.nama, jabatan = x.jabatan
        from jsonb_to_recordset(p->'pengguna') as x(email text, nama text, jabatan text)
       where lower(u.email) = lower(x.email);
    end if;

    delete from cuti_staf.periode_bioku where true;
    insert into cuti_staf.periode_bioku(id, kunci, no_karyawan, tipe_cuti, periode, jumlah, awal, akhir, tgl_hangus, catatan)
    select x.id, x.kunci, x.no_karyawan, coalesce(x.tipe_cuti, 'CT'), x.periode, coalesce(x.jumlah, 0),
           x.awal, x.akhir, x.tgl_hangus, x.catatan
      from jsonb_to_recordset(p->'periode') as x(id bigint, kunci text, no_karyawan text, tipe_cuti text,
             periode int, jumlah int, awal date, akhir date, tgl_hangus date, catatan text);

    delete from cuti_staf.riwayat_bioku where true;
    insert into cuti_staf.riwayat_bioku(id, kunci, no_karyawan, tgl_pengajuan, kode_tipe, nama_tipe, mulai, sampai,
                                        jumlah_hari, keterangan, delegasi, status, tgl_matang, saldo_awal, sisa_saldo, tanggal_cuti)
    select x.id, x.kunci, x.no_karyawan, x.tgl_pengajuan, x.kode_tipe, x.nama_tipe, x.mulai, x.sampai,
           x.jumlah_hari, x.keterangan, x.delegasi, x.status, x.tgl_matang, x.saldo_awal, x.sisa_saldo, x.tanggal_cuti
      from jsonb_to_recordset(p->'riwayat') as x(id bigint, kunci text, no_karyawan text, tgl_pengajuan date,
             kode_tipe text, nama_tipe text, mulai date, sampai date, jumlah_hari int, keterangan text,
             delegasi text, status text, tgl_matang date, saldo_awal int, sisa_saldo int, tanggal_cuti jsonb);

    return jsonb_build_object(
      'tipe_cuti',     (select count(*) from cuti_staf.tipe_cuti),
      'staf',          (select count(*) from cuti_staf.staf),
      'saldo',         (select count(*) from cuti_staf.saldo_bioku),
      'perusahaan',    (select count(*) from cuti_staf.perusahaan),
      'penandatangan', (select count(*) from cuti_staf.penandatangan),
      'periode',       (select count(*) from cuti_staf.periode_bioku),
      'riwayat',       (select count(*) from cuti_staf.riwayat_bioku));
  end
  $fn$;
  revoke all on function cuti_staf.terima_sinkron(jsonb) from public, anon, authenticated;
  grant execute on function cuti_staf.terima_sinkron(jsonb) to service_role;
end
$m006$;

-- SQL Editor tidak menampilkan NOTICE; baris ini hanya tercapai bila blok di atas berhasil.
select '006 OK' as hasil,
       exists(select 1 from information_schema.columns where table_schema = 'cuti_staf'
              and table_name = 'penandatangan' and column_name = 'jabatan') as kolom_jabatan_ada;
