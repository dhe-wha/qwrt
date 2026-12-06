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
