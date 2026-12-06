-- Potongan skema Bioku (kolom yang dibaca sinkron-staf.sh) + data tiruan.
create table departemen (kode text primary key, nama text not null);
create table karyawan (
  no_karyawan text primary key, nik text, nama text not null, perusahaan text not null,
  level_karyawan text not null, departemen text references departemen(kode),
  jabatan text, tgl_join date, status text not null default 'Aktif',
  no_ktp text, telp text, no_rekening text
);
create table saldo_cuti (no_karyawan text references karyawan, tahun int, hak_cuti int not null default 0,
  terpakai int not null default 0, primary key (no_karyawan, tahun));

insert into departemen values ('HRD','Human Resource');
insert into karyawan values
 ('S001','N001','Ani Staf','BJA','Staf','HRD','Staff HR','2020-01-06','Aktif','3201000000000001','0811','123'),
 ('S002','N002','Budi Tanpa Saldo','BTL','Staf',null,'Admin','2024-02-01','Aktif','3201000000000002','0812','456'),
 ('S003',null,'Cici Keluar','IGL','Staf','HRD','Kasir','2019-05-05','Non Aktif',null,null,null),
 ('N001','N900','Dodi Non Staf','BJA','Non Staf','HRD','Operator','2021-01-01','Aktif',null,null,null);
insert into saldo_cuti values ('S001',2026,12,3),('S003',2026,12,0),('N001',2026,12,0);

-- Tiruan fungsi Bioku public.saldo_cuti_berlaku(no_karyawan, tipe) — bentuk keluaran sama dengan aslinya:
-- TABLE(hak int, terpakai int, sisa int, periode_berlaku int, awal_berlaku date, hangus_berikutnya date)
create function saldo_cuti_berlaku(p_no_karyawan text, p_tipe text default 'CT')
returns table(hak integer, terpakai integer, sisa integer, periode_berlaku integer, awal_berlaku date, hangus_berikutnya date)
language sql stable as $$
  select v.hak, v.terpakai, v.sisa, v.periode, v.awal, v.hangus from (values
    ('S001', 24, 13, 11, 2, date '2025-01-16', date '2027-01-16'),
    ('N001', 12,  0, 12, 1, date '2025-06-01', date '2027-06-01')
  ) v(no, hak, terpakai, sisa, periode, awal, hangus)
  where v.no = p_no_karyawan and p_tipe = 'CT'
  -- S002 dan S003: tidak punya periode berlaku → fungsi tidak mengembalikan baris
$$;

-- Riwayat pengajuan cuti Bioku + master tipe (kolom yang dibaca sinkron)
create table tipe_absensi (kode text primary key, nama text not null);
insert into tipe_absensi values ('CT','Cuti Tahunan'),('CP','Cuti Panjang');
create table pengajuan_cuti (
  id bigint primary key, no_karyawan text references karyawan, tgl_pengajuan date, type_cuti text,
  mulai date, sampai date, jumlah_hari int, keterangan text, delegasi text, no_telp text, status text
);
insert into pengajuan_cuti values
 (101,'S001','2026-05-12','CT','2026-06-05','2026-06-06',2,'Urusan keluarga','Budi','0811','riwayat'),
 (102,'S001','2026-11-01','XX',null,null,0,null,null,null,'draft'),          -- tipe tak dikenal, tanggal kosong
 (103,'N001','2026-05-12','CT','2026-06-05','2026-06-06',2,'Non staf','x',null,'riwayat');  -- non staf: tidak ikut
