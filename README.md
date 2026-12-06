# Cuti Staf

Web pribadi untuk mencatat pengajuan cuti staf. Data staf disalin dari Supabase lokal
HRGA Bioku (WSL) ke Supabase cloud, di skema terpisah `cuti_staf`. Pengajuan cuti hanya
tersimpan di cloud dan tidak dikirim balik ke Bioku.

```
cloud/    SQL untuk Supabase cloud (skema cuti_staf + uji)
sinkron/  skrip WSL: salin staf + hak cuti dari Bioku ke cloud
web/      halaman web (GitHub Pages; akar repo mengarahkan ke sini)
docs/     desain, rencana, dan tema asli (docs/tema/index.html)
tests/    uji logika (Node) dan tumpukan Supabase tiruan untuk uji di peramban
```

## Pasang sekali

### 1. Skema di Supabase cloud

Buka Supabase Dashboard → SQL Editor. Tempel isi `cloud/001_skema_cuti_staf.sql`, lalu Run.
Hasil yang diharapkan: `SKEMA OK: 4 tabel di cuti_staf, RLS aktif di semuanya, public tetap N tabel`.
Berkas ini tidak menyentuh tabel lain di proyek. Kalau `cuti_staf` sudah ada, berkas berhenti
tanpa mengubah apa pun.

Lalu tempel isi `cloud/002_uji_skema.sql`, lalu Run. Hasil yang diharapkan: `UJI LULUS`.
Uji ini tidak meninggalkan data apa pun.

### 2. Pengaturan dashboard

1. Settings → Data API → Exposed schemas: **tambahkan** `cuti_staf`. Jangan hapus yang sudah ada.
2. Authentication → Sign In / Providers → Email. Pengaturan ini berlaku untuk **seluruh
   proyek**, termasuk aplikasi lain yang memakai proyek yang sama:
   - "Confirm email" harus **tetap menyala**. Inilah yang mencegah orang lain mendaftar
     dengan email Anda lalu masuk ke web ini.
   - Matikan "Allow new users to sign up" **hanya** kalau aplikasi lain di proyek ini
     tidak butuh pendaftaran. Kalau butuh, biarkan menyala. Web ini tetap aman karena
     hanya email di tabel `cuti_staf.pengguna` yang bisa membaca data.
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
Lalu buka `~/.config/cuti-staf/env` dan isi `CLOUD_SERVICE_KEY`. Boleh kunci lama `service_role`
(diawali `eyJ`) atau kunci baru secret (diawali `sb_secret_`). Skrip memilih cara kirim yang
sesuai dengan jenis kuncinya.

## Sinkron data staf

Stack Supabase Bioku harus menyala (kontainer `supabase-db`).

Mode coba (hanya membaca Bioku, tidak mengirim apa pun):
```bash
bash /mnt/d/claude/caveman/qwrt/sinkron/sinkron-staf.sh --kering
```
Kirim ke cloud:
```bash
bash /mnt/d/claude/caveman/qwrt/sinkron/sinkron-staf.sh
```
Hasil yang diharapkan: `OK: staf N, hak_cuti M (...)`. Jalankan ulang kapan saja, karena
hasilnya sama. Staf yang keluar tidak dihapus dari cloud; hanya statusnya yang diperbarui.

Kolom yang disalin: no karyawan, NIK, nama, PT, departemen, jabatan, tanggal masuk,
status, dan hak cuti per tahun. Kolom berikut **tidak** disalin: No KTP, telp, alamat,
rekening, dan BPJS.

## Aturan saldo

- Sisa = hak cuti tahun itu (dari Bioku) dikurangi cuti **Tahunan** berstatus aktif yang
  mulai di tahun itu.
- Tipe cuti lain (Melahirkan, Menikah, Duka, Lainnya) tercatat tetapi tidak memotong saldo.
- Jumlah hari dihitung sebagai hari kalender, termasuk tanggal mulai dan sampai.
- Pengajuan yang dibatalkan tidak lagi memotong saldo.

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
Perintah terakhir membuka web di http://localhost:8099 dengan Supabase tiruan.
Akun ujinya `pemilik@uji.local` / `rahasia123`. Matikan dengan `bash tests/e2e/tumpukan.sh turun`.
