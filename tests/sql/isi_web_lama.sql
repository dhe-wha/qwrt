-- Pengajuan web model lama (sebelum 005), untuk menguji pemetaan di 005.
insert into cuti_staf.staf(no_karyawan, nama, status) values ('W1', 'Web Lama', 'Aktif');
insert into cuti_staf.pengajuan_cuti(no_karyawan, type_cuti, mulai, sampai, jumlah_hari, status) values
  ('W1','Tahunan','2026-03-02','2026-03-04',3,'aktif'),
  ('W1','Menikah','2026-04-01','2026-04-03',3,'aktif'),
  ('W1','Duka','2026-05-04','2026-05-05',2,'batal'),
  ('W1','Melahirkan','2026-06-01','2026-06-01',1,'aktif');
