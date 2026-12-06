# Web Pengajuan Cuti Staf (Supabase Cloud + GitHub) — Desain

Tanggal: 2026-12-06

## Maksud

Dedi butuh web pribadi untuk membuat pengajuan cuti staf. Sumber data staf
adalah Supabase lokal Bioku (WSL). Datanya disalin ke Supabase cloud pribadi
(proyek khusus `qwrt`, `plfxxbsolmahgcteptaq`), dan web-nya disimpan di GitHub. Web ini terpisah dari
aplikasi HRGA Bioku.

**Perubahan 2026-12-06:** semula memakai proyek `fergturaafsmuqjuamsq`, yang juga
dipakai aplikasi payslip dengan login OTP karyawan. Pindah ke proyek baru `qwrt`
karena pengaturan Auth dan tabel `auth.users` berlaku untuk seluruh proyek, sehingga
mengubahnya bisa mengganggu payslip. Isolasi skema `cuti_staf` tetap dipertahankan.

## Tujuan

- Data staf aktif dan hak cuti tersalin dari Bioku lokal ke cloud lewat skrip
  yang bisa dijalankan ulang.
- Web bertema "Glassy Sidebar - Portal HRGA" (`index.html` di folder ini)
  untuk mengisi dan melihat pengajuan cuti.
- Sisa saldo dihitung otomatis.

## Bukan tujuan

- Pengajuan **tidak** dikirim balik ke Bioku. Alurnya satu arah: data staf
  dari lokal ke cloud.
- Tidak ada alur persetujuan atasan.
- Tidak ada cetak surat cuti.
- Non Staf tidak ikut.

## Anti-tujuan (gagal walau "jalan")

- Data staf bisa dibaca orang lain yang tahu link GitHub Pages.
- Kunci `service_role` ikut ter-commit ke GitHub.
- Sinkron diam-diam menghapus atau mengubah pengajuan cuti di cloud.

## Batasan

- GitHub Pages bersifat statis dan publik. Kunci `anon` di HTML terbaca siapa
  saja, jadi keamanan bergantung penuh pada RLS dan login.
- Postgres Bioku ada di kontainer `supabase-db`. `psql` tidak terpasang di
  host, jadi semua akses lewat `docker exec`.
- Docker WSL tidak selalu menyala dan perlu dinyalakan sebelum sinkron.

## Pendekatan yang dipertimbangkan

- **A. Skrip sinkron di WSL** (dipilih Dedi): membaca dari `supabase-db`,
  lalu upsert ke cloud lewat REST memakai `service_role`. Bisa diulang dan
  bisa dipasang cron.
- B. Ekspor/impor CSV manual lewat dashboard. Ditolak karena harus diulang
  manual setiap ada perubahan staf.

## Desain

### 1. Skema cloud — `cloud/001_skema_cloud.sql` (dijalankan di SQL Editor dashboard)

**Terpisah total dari data yang sudah ada di proyek cloud.** Proyek
`fergturaafsmuqjuamsq` sudah berisi tabel untuk kebutuhan lain, dan tabel itu
tidak boleh disentuh.

- Semua objek dibuat di skema baru bernama **`cuti_staf`**, bukan `public`.
  Tidak ada satu pun perintah yang membuat, mengubah, atau menghapus objek di
  `public` atau skema lain.
- Gerbang di awal berkas: kalau skema `cuti_staf` sudah ada dan berisi tabel
  lain selain milik desain ini, berkas berhenti dengan `raise exception`
  sebelum mengubah apa pun. Tidak memakai `create table if not exists`
  sebagai pengaman diam-diam.
- Skema ini harus ditambahkan sekali ke Settings → Data API → Exposed
  schemas. Tambahkan, jangan ganti, sehingga `public` tetap terbuka seperti
  sebelumnya.
- Web memanggil `createClient(url, key, { db: { schema: 'cuti_staf' } })`.
  Skrip sinkron mengirim header `Content-Profile: cuti_staf` dan
  `Accept-Profile: cuti_staf`.
- `auth.users` bersama dengan kebutuhan lain. Satu akun login untuk web ini
  boleh ditambahkan, tetapi akun yang sudah ada tidak diubah.
- Di akhir berkas ada pemeriksaan: jumlah tabel di `public` sebelum dan
  sesudah dijalankan harus sama.

Tabel di skema `cuti_staf`:

- `staf`: `no_karyawan` (pk), `nik` (kolom `karyawan.nik`, Nomor Induk Karyawan), `nama`, `perusahaan`, `departemen` (nama, bukan
  kode), `jabatan`, `tgl_join`, `status`, `disinkron_pada`.
- `hak_cuti`: `no_karyawan`, `tahun`, `hak_cuti` (pk `no_karyawan, tahun`).
- `pengajuan_cuti`: `id`, `no_karyawan` (fk `staf`), `tgl_pengajuan`,
  `type_cuti`, `mulai`, `sampai`, `jumlah_hari`, `keterangan`, `delegasi`,
  `no_telp`, `status` (`aktif`/`batal`), `dibuat_pada`.
- View `v_saldo_cuti`: hak cuti tahun berjalan dikurangi jumlah hari dari
  pengajuan berstatus `aktif` di tahun itu.
- RLS aktif di semua tabel. Policy hanya mengizinkan `auth.email()` milik
  Dedi. `service_role` melewati RLS, jadi sinkron tetap jalan.
- Kolom sengaja minimal: tidak ada No KTP, alamat, telp pribadi, rekening,
  atau BPJS.

### 2. Skrip sinkron — `sinkron/sinkron-staf.sh` (dijalankan di WSL)

- Ambil `karyawan` dengan `level_karyawan='Staf'` (semua status), join
  `departemen` untuk mendapat nama departemen, ditambah `saldo_cuti.hak_cuti`.
  Hasilnya diekspor sebagai JSON lewat
  `docker exec supabase-db psql ... -c "select json_agg(...)"`.
- Kirim ke cloud dengan `curl` POST ke `/rest/v1/staf` dan `/rest/v1/hak_cuti` (skema `cuti_staf` lewat header profil)
  memakai header `Prefer: resolution=merge-duplicates`.
- Staf yang keluar tidak dihapus. Kolom `status`-nya diperbarui, sehingga
  pengajuan lamanya tetap utuh.
- Kunci dibaca dari `~/.config/cuti-staf/env` (chmod 600), di luar repo.
- Di akhir, skrip mencetak jumlah baris yang dikirim dan jumlah baris di cloud
  sesudahnya. Kalau tidak sama, skrip keluar dengan kode galat.

### 3. Web — `web/index.html` (GitHub Pages)

- Memakai tema Glassy Sidebar. Menu: Pengajuan Cuti, Daftar Pengajuan, Data
  Staf.
- Login: email + password Supabase Auth. Akun dibuat Dedi di dashboard, dan
  pendaftaran publik dimatikan.
- Form: pilih staf (cari nama, no karyawan, atau NIK), lalu sisa saldo tampil. Isi tanggal mulai
  dan sampai, dan jumlah hari dihitung otomatis. Lalu isi tipe, keterangan,
  delegasi, dan telp, kemudian simpan.
- Daftar: filter staf, tahun, dan status. Pengajuan bisa dibatalkan
  (status `batal`) sehingga saldo kembali.
- `supabase-js` dari CDN. URL proyek dan kunci `anon` ditulis langsung di
  HTML; ini aman selama RLS benar.

### 4. Repo GitHub

- Isi repo: `web/`, `cloud/`, `sinkron/`, `README.md`, dan `.gitignore`
  (mengabaikan `*.env` dan `env`).
- Repo disarankan private. GitHub Pages dari repo private butuh paket berbayar;
  kalau tidak tersedia, repo dibuat publik dan keamanan bergandeng pada RLS.

## Keputusan dari Claude (silakan dikoreksi)

- Jumlah hari dihitung sebagai hari kalender. Pengurangan hari libur dan
  Minggu tidak termasuk di versi pertama.
- Pengajuan berstatus `batal` tidak mengurangi saldo.
- Hanya satu akun (email Dedi) yang diizinkan.
- Tipe cuti berupa daftar tetap: Tahunan, Melahirkan, Menikah, Duka, Lainnya.

## Diserahkan ke pembangun

- Detail tata letak di dalam tema.
- Format tampilan tanggal (gaya Indonesia, `dd MMM yyyy`).
