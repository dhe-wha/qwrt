# Cuti Staf

Web pribadi untuk mencatat pengajuan cuti staf. Data staf disalin dari Supabase lokal
HRGA Bioku (WSL) ke Supabase cloud (proyek khusus `qwrt`), di skema terpisah `cuti_staf`. Pengajuan cuti hanya
tersimpan di cloud dan tidak dikirim balik ke Bioku.

```
cloud/    SQL untuk Supabase cloud (skema cuti_staf + uji)
sinkron/  skrip WSL: salin staf + hak cuti dari Bioku ke cloud
web/      halaman web (GitHub Pages; akar repo mengarahkan ke sini): index.html + tema.css + app.js
pwa/      versi HP (PWA) di /pwa/: memakai tema.css & app.js yang sama, ditambah pwa.css, hp.js, manifest, service worker
docs/     desain, rencana, dan tema asli (docs/tema/index.html)
tests/    uji logika (Node) dan tumpukan Supabase tiruan untuk uji di peramban
```

## Pasang sekali

### 1. Skema di Supabase cloud

Buka Supabase Dashboard → SQL Editor. Tempel isi `cloud/001_skema_cuti_staf.sql`, lalu Run.
Hasil yang diharapkan: `SKEMA OK: 4 tabel di cuti_staf, RLS aktif di semuanya, public tetap N tabel`.
Berkas ini tidak menyentuh tabel lain di proyek. Kalau `cuti_staf` sudah ada, berkas berhenti
tanpa mengubah apa pun.

Lalu jalankan `cloud/003_saldo_bioku.sql` dengan cara yang sama. Hasil yang diharapkan:
satu baris `003 OK | true | true`.

Lalu jalankan `cloud/004_riwayat_bioku.sql` (hasil `004 OK | true`), `cloud/005_form_kartu_setting.sql` (hasil `005 OK`), dan `cloud/006_nama_kartu.sql` (hasil `006 OK | true`), `cloud/007_staf_web.sql` (hasil `007 OK | true`), `cloud/008_dokumen_staf.sql` (hasil `008 OK | true`), `cloud/009_hak_dokumen.sql` (hasil `009 OK | true`), `cloud/010_bpjs_keluarga.sql` (hasil `010 OK | true`), `cloud/011_staf_web_bpjs.sql` (hasil `011 OK | true`), dan `cloud/012_keluarga_web.sql` (hasil `012 OK | true`), berurutan.

Terakhir jalankan `cloud/002_uji_skema.sql`. Hasil yang diharapkan: satu baris
`UJI LULUS | 0 | 0`. Uji ini tidak meninggalkan data apa pun.

SQL Editor tidak menampilkan pesan NOTICE, jadi hasil `Success` tanpa ERROR pada `001`
sudah berarti berhasil.

### 2. Pengaturan dashboard

1. Settings → Data API → Exposed schemas: **tambahkan** `cuti_staf`. Jangan hapus yang sudah ada.
2. Authentication → Sign In / Providers → Email: matikan "Allow new users to sign up" dan
   biarkan "Confirm email" menyala. Aman, karena proyek `qwrt` khusus untuk web cuti ini.
   **Jangan** pakai proyek payslip: pengaturan Auth berlaku untuk seluruh proyek dan
   bisa mengganggu OTP karyawan.
3. Authentication → Users → Add user: buat akun login (email + password), centang auto confirm.
4. SQL Editor: daftarkan email itu sebagai pengguna web ini:
   `insert into cuti_staf.pengguna(email) values ('email-login-anda');`

### 3. Kunci web

Isi `SUPABASE_ANON` di `web/config.js` dengan kunci **anon public**
(Project Settings → API Keys). Kunci ini memang untuk peramban. Akses data dijaga oleh
login dan RLS. **Jangan pernah** menaruh kunci `service_role` di folder `web/`.

### 4. Kunci sinkron (WSL)

```bash
mkdir -p ~/.config/cuti-staf
```
```bash
cp /mnt/d/claude/caveman/qwrt/sinkron/env.contoh ~/.config/cuti-staf/env
```
```bash
chmod 600 ~/.config/cuti-staf/env
```
Lalu isi kunci secret tanpa menampilkannya di layar:
```bash
bash /mnt/d/claude/caveman/qwrt/sinkron/isi-kunci.sh
```
Tempel kuncinya (tidak terlihat), lalu tekan Enter. Boleh kunci lama `service_role`
(diawali `eyJ`) atau kunci baru secret (diawali `sb_secret_`). Skrip memilih cara kirim yang
sesuai dengan jenis kuncinya.

## Sinkron data staf

Stack Supabase Bioku harus menyala (kontainer `supabase-db`). WSL mematikan diri saat tidak ada
terminal yang terbuka, jadi jalankan dari terminal WSL yang tetap terbuka sampai sinkron selesai.

Mode coba (hanya membaca Bioku, tidak mengirim apa pun):
```bash
bash /mnt/d/claude/caveman/qwrt/sinkron/sinkron-staf.sh --kering
```
Kirim ke cloud:
```bash
bash /mnt/d/claude/caveman/qwrt/sinkron/sinkron-staf.sh
```
Hasil yang diharapkan: `OK: staf N, saldo N, riwayat M (...)`. Jalankan ulang kapan saja, karena
hasilnya sama. Staf yang keluar tidak dihapus dari cloud; hanya statusnya yang diperbarui.

Kolom yang disalin: no karyawan, NIK, nama, PT, departemen, jabatan, tanggal masuk,
status, saldo cuti tahunan menurut Bioku, riwayat pengajuan cuti staf di Bioku (tanpa no telp), no BPJS
Ketenagakerjaan, no BPJS Kesehatan, no Mandiri Inhealth, dan keluarga staf (hubungan, nama, JK, tanggal lahir,
no BPJS Kesehatan, no Inhealth; perlu migrasi 010). Data ini tampil di kartu detail saat baris Data Staf diklik. Nomor BPJS/Inhealth staf juga bisa diubah lewat Edit (staf_web, migrasi 011); nilai web tidak ditimpa sinkron. Data keluarga bisa diubah, dihapus, dan ditambah di kartu detail (keluarga_web, migrasi 012); data Bioku tidak berubah dan perubahan web tidak ditimpa sinkron.
Riwayat Bioku tampil di Daftar Pengajuan dengan sumber "Bioku" dan tidak bisa diubah dari web. Kolom berikut **tidak** disalin: No KTP (staf maupun keluarga), telp, alamat,
rekening, dan tempat lahir.

## Monitoring Dokumen (Transport Cuti, Kompensasi Cuti Panjang, Sewa Rumah)

Data lama dari Bioku (nomor surat F-TPCT, F-KCPK, F-TSRS milik staf) diimpor SEKALI:
```bash
bash /mnt/d/claude/caveman/qwrt/sinkron/impor-dokumen.sh --kering
```
```bash
bash /mnt/d/claude/caveman/qwrt/sinkron/impor-dokumen.sh
```
Jalankan sesudah sinkron-staf.sh (staf harus sudah ada di cloud). Aman diulang: tidak dobel dan tidak menimpa
perubahan di web. Dokumen berikutnya dicatat di menu Monitoring Dokumen. Status mengikuti tanggal: Dibuat,
lalu Dikirim (Transport Cuti) / Diajukan (Kompensasi Cuti Panjang, Sewa Rumah) begitu tanggalnya diisi.

## Report Kehadiran

Menu **Report Kehadiran** menampilkan kehadiran staf per bulan: `H` bila tidak cuti, kode cuti (CT, CK, P25, ...) bila cuti.
Sumbernya realisasi cuti: pengajuan web dan riwayat Bioku yang tidak batal (`tanggal_cuti`, cadangan rentang mulai–sampai);
riwayat nomor lama ikut ke staf dengan kunci yang sama. Kolom hari Minggu berwarna beda. Tombol **Export Excel** membuat
berkas `.xlsx` langsung di browser (`web/xlsx-mini.js`, tanpa pustaka luar). Tidak butuh migrasi.

## Versi HP (PWA)

Buka https://qwrt.dhee.click/pwa/ di Chrome Android → menu ⋮ → **Tambahkan ke layar utama** / **Instal aplikasi**.
Fiturnya sama dengan web karena kodenya sama (`web/app.js`); `pwa/` hanya mengatur tampilan HP. Data tetap butuh internet.
Setiap rilis, naikkan `?v=` di `web/index.html` DAN `pwa/index.html` bersamaan.

## Aturan saldo

- Hak cuti tahunan (CT) dihitung oleh Bioku sendiri lewat fungsi
  `saldo_cuti_berlaku(no_karyawan, 'CT')`, per periode tanggal masuk dan dengan aturan
  hangus Bioku. Sinkron menyimpan hasilnya (hak, terpakai, sisa, awal periode) ke `saldo_bioku`.
- **Sisa di web = sisa Bioku saat sinkron terakhir − cuti Tahunan aktif yang diajukan di
  web sejak awal periode berlaku.** Web terpisah dari Bioku: pengajuan di web tidak
  pernah masuk ke Bioku.
- Tipe cuti lain (Melahirkan, Menikah, Duka, Lainnya) tercatat tetapi tidak memotong saldo.
- Jumlah hari dihitung sebagai hari kalender, termasuk tanggal mulai dan sampai.
- Pengajuan yang dibatalkan tidak lagi memotong saldo.
- Staf yang di Bioku tidak punya periode CT yang berlaku mendapat sisa 0.

## Uji

```bash
node --test "tests/*.test.cjs"
```
Di WSL, dengan Docker:
```bash
bash sinkron/uji/uji-kering.sh
```
```bash
bash sinkron/uji/uji-kirim.sh
```
```bash
bash sinkron/uji/uji-kunci.sh
```
```bash
bash tests/e2e/tumpukan.sh naik
```
Perintah terakhir membuka web di http://localhost:8099/web/ dan versi HP di http://localhost:8099/pwa/ dengan Supabase tiruan.
Akun ujinya `pemilik@uji.local` / `rahasia123`. Matikan dengan `bash tests/e2e/tumpukan.sh turun`.
