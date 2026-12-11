-- Potongan skema Bioku (kolom yang dibaca sinkron-staf.sh) + data tiruan.
-- Orang: Ani (staf S001, dulu Non Staf N0LD — satu kunci K1), Budi (S002), Cici (S003, keluar,
-- tanpa identitas_cuti → utuh=false), Dodi (N001, Non Staf lain — tidak boleh ikut).
create table departemen (kode text primary key, nama text not null);
create table bagian (kode text primary key, nama text not null);
create table perusahaan (kode text primary key, nama text not null);
create table karyawan (
  no_karyawan text primary key, nik text, nama text not null, perusahaan text not null,
  level_karyawan text not null, departemen text references departemen(kode), bagian text,
  jabatan text, tgl_join date, tgl_diangkat date, status text not null default 'Aktif', jk text,
  atasan_1 text, atasan_2 text, no_ktp text, telp text, no_rekening text, alamat text
);
create table identitas_cuti (no_karyawan text primary key, kunci text not null);
create table saldo_cuti (no_karyawan text, tahun int, hak_cuti int, primary key (no_karyawan, tahun));
create table saldo_cuti_periode (id bigint primary key, no_karyawan text, tipe_cuti text, periode int,
  jumlah int, awal date, akhir date, tgl_hangus date, catatan text);
create table tipe_absensi (kode text primary key, nama text not null, jatah_hari int, berlaku_untuk text,
  khusus_jk text, aktif boolean default true);
create table approver (no_karyawan text, level_approver text, perusahaan text, aktif boolean);
create table pengajuan_cuti (
  id bigint primary key, no_karyawan text, tgl_pengajuan date, type_cuti text, mulai date, sampai date,
  jumlah_hari int, keterangan text, delegasi text, no_telp text, status text, tgl_matang date,
  saldo_awal int, sisa_saldo int, tanggal_cuti jsonb
);

insert into departemen values ('HRD','Human Resource');
insert into bagian values ('B1','Bagian Satu');
insert into perusahaan values ('BJA','Biomasa Jaya Abadi');
insert into karyawan values
 ('S001','N001A','Ani Staf','BJA','Staf','HRD','B1','Staff HR','2020-01-06',null,'Aktif','Perempuan','S002',null,'3201000000000001','0811','123','Jl. Rahasia'),
 ('S002','N002','Budi Tanpa Saldo','BJA','Staf',null,null,'Admin','2024-02-01',null,'Aktif','Laki-Laki',null,null,'3201000000000002','0812','456',null),
 ('S003',null,'Cici Keluar','BJA','Staf','HRD',null,'Kasir','2019-05-05',null,'Non Aktif',null,null,null,null,null,null,null),
 ('N0LD','L001','Ani Staf','BJA','Non Staf','HRD',null,'Operator','2018-03-01','2019-01-01','Non Aktif','Perempuan',null,null,null,null,null,null),
 ('N001','N900','Dodi Non Staf','BJA','Non Staf','HRD',null,'Operator','2021-01-01',null,'Aktif',null,null,null,null,null,null,null);
insert into identitas_cuti values ('S001','KTP:3201000000000001'),('N0LD','KTP:3201000000000001'),('S002','KTP:3201000000000002'),('N001','KTP:3201000000000009');
insert into saldo_cuti_periode values
 (1,'S001','CT',2,12,'2025-01-16','2026-01-15','2028-01-15',null),
 (2,'N0LD','CT',1,12,'2019-01-01','2019-12-31','2021-12-31','dari nomor lama'),
 (3,'N001','CT',1,12,'2022-01-01','2022-12-31','2024-12-31',null);          -- Non Staf lain: tidak ikut
insert into tipe_absensi values
 ('CT','CT - CUTI TAHUNAN',null,'Semua',null,true),('CP','CP - CUTI PERJALANAN',null,'Staf',null,true),
 ('P21','P21 - IZIN KARYAWAN SENDIRI NIKAH',3,'Semua',null,true),('X9','X9 - LAIN',null,'Semua',null,true);
insert into approver values ('S002','Direktur','BJA',true),('S001','HR-GA','BJA',true),('S003','HR-GA','BJA',false);
insert into pengajuan_cuti values
 (101,'S001','2026-05-12','CT','2026-06-05','2026-06-06',2,'Urusan keluarga','Budi','0811','riwayat',null,11,9,'["2026-06-05","2026-06-06"]'),
 (102,'S001','2026-11-01','XX',null,null,0,null,null,null,'draft',null,0,0,null),           -- tipe tak dikenal, tanpa tanggal
 (103,'N001','2026-05-12','CT','2026-06-05','2026-06-06',2,'Non staf lain','x',null,'riwayat',null,0,0,null),
 (104,'N0LD','2019-06-01','CT','2019-06-03','2019-06-04',2,'Cuti nomor lama',null,null,'riwayat',null,0,0,null);

-- Tiruan fungsi Bioku public.saldo_cuti_berlaku(no_karyawan, tipe) — bentuk keluaran sama dengan aslinya.
create function saldo_cuti_berlaku(p_no_karyawan text, p_tipe text default 'CT')
returns table(hak integer, terpakai integer, sisa integer, periode_berlaku integer, awal_berlaku date, hangus_berikutnya date)
language sql stable as $$
  select v.hak, v.terpakai, v.sisa, v.periode, v.awal, v.hangus from (values
    ('S001', 24, 13, 11, 2, date '2025-01-16', date '2027-01-16')
  ) v(no, hak, terpakai, sisa, periode, awal, hangus)
  where v.no = p_no_karyawan and p_tipe = 'CT'
$$;

-- Pengguna aplikasi Bioku (untuk nama "Dibuat" di kartu); hanya email yang terdaftar di cloud yang boleh terkirim.
create table role (role_id text primary key, nama_role text);
create table app_user (id int primary key, email text, nama text, role_id text);
insert into role values ('hrga','HR-GA Officer'),('admin','Admin');
insert into app_user values (1,'Pemilik@Uji.Local','Pemilik Uji','hrga'),(2,'orang.lain@uji.local','Orang Lain','admin');

-- Nomor surat dokumen staf (Monitoring Dokumen). View disederhanakan: no_karyawan dari isi.nik.
create table nomor_surat (id bigint primary key, type_kode text, nomor_lengkap text, tanggal_surat date,
  keterangan text, status text, isi jsonb);
create view v_nomor_acting as
  select s.*, k.no_karyawan, k.level_karyawan from nomor_surat s left join karyawan k on k.no_karyawan = s.isi->>'nik';
insert into nomor_surat values
 (501,'F-TPCT','001/F-TPCT/I/2026','2026-01-02','Transport cuti','terpakai','{"nik":"S001","tgl_dibuat":"2026-01-02","tgl_dikirim":"2026-01-05","transportasi":"Darat","penginapan":"Tidak"}'),
 (502,'F-TSRS','002/F-TSRS/I/2026','2026-01-08','Sewa rumah','terpakai','{"nik":"S001","tgl_spk_mulai":"2026-01-01","tgl_spk_sampai":"2026-12-31","dari":"bukan-tanggal"}'),
 (503,'F-KCPK','003/F-KCPK/I/2026','2026-03-11',null,'dipesan','{"nik":"S002","tgl_dibuat":"2026-03-11"}'),
 (504,'F-TPCT','004/F-TPCT/I/2026','2026-01-03',null,'terpakai','{"nik":"N001"}'),     -- Non Staf: tidak ikut
 (505,'F-TPCT','005/F-TPCT/I/2026','2026-01-04',null,'batal','{"nik":"S001"}'),         -- batal: tidak ikut
 (506,'SK','006/SK/I/2026','2026-01-04',null,'terpakai','{"nik":"S001"}');              -- jenis lain: tidak ikut

-- BPJS, Inhealth & keluarga (sinkron 010). no_ktp keluarga & Non Staf (Dodi) tidak boleh ikut; "0" dianggap kosong.
alter table karyawan add column no_bpjs text, add column no_jamsostek text;
update karyawan set no_jamsostek = '11122233344', no_bpjs = '0001112223334' where no_karyawan = 'S001';
update karyawan set no_jamsostek = '0', no_bpjs = '0009998887776' where no_karyawan = 'S002';
update karyawan set no_jamsostek = '55566677788' where no_karyawan = 'N001';
create table staf_pribadi (no_karyawan text primary key, desa text, no_inhealth text);
insert into staf_pribadi values ('S001', 'Desa Rahasia', '8001234567'), ('N001', null, '8009999999');
create table staf_keluarga (id bigint primary key, no_karyawan text, hubungan text, urutan int, nama text, no_ktp text, jk text,
  tempat_lahir text, tgl_lahir date, no_inhealth text, no_bpjs_kes text);
insert into staf_keluarga values
 (11, 'S001', 'Istri', 1, 'Ina Keluarga', '3201000000000077', 'Perempuan', 'Kota Rahasia', '1991-02-03', '8001234568', '0001112223335'),
 (12, 'S001', 'Anak', 2, 'Ali Keluarga', null, 'Laki-Laki', null, '2015-06-07', '-', '0'),
 (13, 'N001', 'Istri', 1, 'Dewi Keluarga Dodi', null, 'Perempuan', null, null, null, null);
