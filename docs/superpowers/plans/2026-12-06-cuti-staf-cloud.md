# Web Pengajuan Cuti Staf Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Web statis di GitHub Pages untuk mengisi pengajuan cuti staf, dengan data staf disalin dari Supabase lokal Bioku ke skema `cuti_staf` di Supabase cloud pribadi.

**Architecture:** Tiga bagian lepas: (1) berkas SQL yang membuat skema `cuti_staf` terisolasi di proyek cloud, (2) skrip bash di WSL yang membaca `supabase-db` dan meng-upsert ke cloud via REST, (3) satu `index.html` bertema Glassy Sidebar yang memakai `supabase-js` dengan `db.schema='cuti_staf'`. Logika murni web (hitung hari, saring, saldo) dipisah ke `web/cuti-logika.js` supaya bisa diuji dengan Node.

**Tech Stack:** PostgreSQL (Supabase), bash + curl + `docker exec psql`, HTML/CSS/JS polos, `@supabase/supabase-js@2` dari CDN jsDelivr, `node --test` untuk uji.

**Spec:** `docs/superpowers/specs/2026-12-06-cuti-staf-cloud-design.md`

## Global Constraints

- Semua objek cloud di skema `cuti_staf`. Tidak ada perintah yang menyentuh `public` atau skema lain.
- Tidak ada `create table if not exists` sebagai pengaman; gerbang eksplisit dengan `raise exception`.
- Berkas SQL diawali `\set ON_ERROR_STOP on` hanya bila dijalankan via psql; untuk SQL Editor dashboard dipakai blok `do $$ ... $$` dengan `raise exception`.
- Kolom staf: `no_karyawan, nik, nama, perusahaan, departemen (nama), jabatan, tgl_join, status`. **Tidak** `no_ktp`, alamat, telp pribadi, rekening, BPJS.
- Tipe cuti: `Tahunan`, `Melahirkan`, `Menikah`, `Duka`, `Lainnya`.
- Jumlah hari = hari kalender, inklusif (`sampai - mulai + 1`).
- Pengajuan `batal` tidak mengurangi saldo.
- Kunci `service_role` hanya di `~/.config/cuti-staf/env` (WSL, chmod 600). `.gitignore` mengabaikan `env`, `*.env`.
- Email pemilik **tidak** ditulis di berkas repo (repo bisa publik). Akses diatur lewat tabel `cuti_staf.pengguna` yang diisi manual di dashboard.
- Perintah untuk Dedi: satu perintah per blok, tanpa placeholder, sebut hasil yang diharapkan.

## Review Focus

1. Skema `cuti_staf` sudah ada dari percobaan sebelumnya → berkas SQL harus berhenti, bukan menimpa. (Task 1, uji gerbang)
2. `sampai` lebih awal dari `mulai` → form menolak, tidak menyimpan `jumlah_hari` negatif. (Task 3, `hitungHari` + `check` di tabel)
3. Pengajuan melebihi sisa saldo → form memperingatkan dan menolak simpan untuk tipe `Tahunan`. (Task 3)
4. Staf tanpa baris `saldo_cuti` di Bioku → tetap tersalin, hak cuti 0, layar menampilkan "0" bukan kosong/NaN. (Task 2, Task 3)
5. Pengguna login tetapi emailnya tidak ada di `cuti_staf.pengguna` → semua query kosong, layar menampilkan pesan "akun tidak diizinkan", bukan tabel kosong tanpa penjelasan. (Task 4)

---

## File Structure

```
cuti-staf/                      (repo git = D:\claude\caveman\qwrt)
├── cloud/001_skema_cuti_staf.sql   skema, tabel, view, RLS, gerbang, pemeriksaan akhir
├── cloud/002_uji_skema.sql         uji: insert-update-batal lalu hitung saldo, raise bila salah, rollback
├── sinkron/sinkron-staf.sh         baca Bioku, upsert cloud, cocokkan jumlah
├── sinkron/env.contoh              contoh isi env tanpa nilai rahasia
├── web/index.html                  UI tema Glassy Sidebar
├── web/cuti-logika.js              fungsi murni (dipakai index.html dan uji)
├── tests/cuti-logika.test.mjs      node --test
├── index.html                      tema asli (referensi, tidak di-deploy)
├── .gitignore
└── README.md
```

---

### Task 1: Skema cloud `cuti_staf`

**Files:**
- Create: `cloud/001_skema_cuti_staf.sql`
- Create: `cloud/002_uji_skema.sql`

**Interfaces:**
- Produces (dipakai Task 2–4):
  - `cuti_staf.staf(no_karyawan text pk, nik text, nama text not null, perusahaan text, departemen text, jabatan text, tgl_join date, status text not null, disinkron_pada timestamptz default now())`
  - `cuti_staf.hak_cuti(no_karyawan text fk staf, tahun int, hak_cuti int not null default 0, pk(no_karyawan,tahun))`
  - `cuti_staf.pengajuan_cuti(id bigint identity pk, no_karyawan text fk staf, tgl_pengajuan date default current_date, type_cuti text check in 5 tipe, mulai date not null, sampai date not null, jumlah_hari int not null, keterangan text, delegasi text, no_telp text, status text default 'aktif' check in ('aktif','batal'), dibuat_pada timestamptz default now(), check (sampai >= mulai), check (jumlah_hari = sampai - mulai + 1))`
  - `cuti_staf.pengguna(email text pk)`
  - `cuti_staf.boleh() returns boolean` — `security definer`, `set search_path=''`, true bila `auth.email()` ada di `pengguna`.
  - View `cuti_staf.v_saldo_cuti(no_karyawan, tahun, hak_cuti, terpakai, sisa)` dengan `security_invoker = true`; `terpakai` = jumlah `jumlah_hari` pengajuan `aktif` bertipe `Tahunan` yang `extract(year from mulai) = tahun`.
  - RLS: `staf`, `hak_cuti` select bila `boleh()`; `pengajuan_cuti` select/insert/update bila `boleh()`; `pengguna` tanpa policy (hanya service_role/dashboard).
  - Grant `usage` skema + hak tabel ke `authenticated` dan `service_role`; **tidak** ke `anon`.

- [ ] **Step 0: `git init -b main` di `D:\claude\caveman\qwrt`** (folder belum repo git; semua commit di bawah butuh ini)

- [ ] **Step 1: Tulis uji `cloud/002_uji_skema.sql`**

Satu blok `do $$` di dalam `begin; ... rollback;` yang: insert staf `UJI-1`, hak_cuti 2026 = 12, dua pengajuan Tahunan 3 hari dan 2 hari, satu Menikah 3 hari, lalu batalkan yang 2 hari. Assert `v_saldo_cuti.sisa = 9` untuk `UJI-1`/2026; assert insert dengan `sampai < mulai` gagal (tangkap `check_violation`); `raise exception` dengan pesan jelas bila salah, `raise notice 'UJI LULUS'` bila benar. Akhiri dengan `rollback`.

- [ ] **Step 2: Jalankan uji sebelum skema ada**

Jalankan di SQL Editor dashboard. Expected: galat `relation "cuti_staf.staf" does not exist`.

- [ ] **Step 3: Tulis `cloud/001_skema_cuti_staf.sql`**

Urutan: (a) blok `do $$` gerbang — bila skema `cuti_staf` ada dan berisi tabel di luar `{staf,hak_cuti,pengajuan_cuti,pengguna}`, atau bila sudah berisi salah satu tabel itu, `raise exception 'cuti_staf sudah ada — hentikan'`; simpan jumlah tabel `public` ke tabel sementara `_hitung_public`; (b) `create schema cuti_staf`; (c) tabel, fungsi, view, RLS, grant sesuai Interfaces; (d) `create index` pada `pengajuan_cuti(no_karyawan)` dan `(mulai)`; (e) pemeriksaan akhir: jumlah tabel `public` sama dengan `_hitung_public`, 4 tabel ada di `cuti_staf`, RLS aktif di keempatnya — `raise exception` bila tidak. Seluruh berkas dalam satu transaksi (SQL Editor menjalankannya sebagai satu permintaan; gagal di mana pun = tidak ada yang tertinggal).

- [ ] **Step 4: Jalankan skema lalu uji**

Jalankan `001` di SQL Editor. Expected: sukses tanpa galat. Jalankan `002`. Expected: notice `UJI LULUS`. Jalankan `001` sekali lagi. Expected: galat `cuti_staf sudah ada — hentikan` (Review Focus 1).

- [ ] **Step 5: Langkah manual dashboard (Dedi)**

Settings → Data API → Exposed schemas: **tambahkan** `cuti_staf`, biarkan yang lain. Authentication → Providers → Email: matikan "Allow new users to sign up". Authentication → Users → Add user (email + password Dedi). SQL Editor: `insert into cuti_staf.pengguna(email) values ('<email login>');` — perintah ini ditulis Dedi sendiri, tidak masuk repo.

- [ ] **Step 6: Commit**

```bash
git add cloud/
git commit -m "feat(cloud): skema cuti_staf terisolasi dengan RLS"
```

---

### Task 2: Skrip sinkron WSL

**Files:**
- Create: `sinkron/sinkron-staf.sh`
- Create: `sinkron/env.contoh`

**Interfaces:**
- Consumes: tabel `cuti_staf.staf`, `cuti_staf.hak_cuti` (Task 1).
- Produces: perintah `bash sinkron/sinkron-staf.sh [--kering]`. Env dari `~/.config/cuti-staf/env`: `CLOUD_URL=https://fergturaafsmuqjuamsq.supabase.co`, `CLOUD_SERVICE_KEY=...`.

- [ ] **Step 1: Tulis mode `--kering` dulu**

`--kering` hanya mengambil data dari `supabase-db` dan mencetak `staf: N baris, hak_cuti: M baris` plus 2 baris contoh, tanpa memanggil cloud. Query staf: `karyawan k left join departemen d on d.kode=k.departemen where k.level_karyawan='Staf'`, kolom sesuai Global Constraints dengan `departemen = coalesce(d.nama, k.departemen)`. Query hak cuti: `saldo_cuti s join karyawan k ... where level_karyawan='Staf'`, kolom `no_karyawan, tahun, hak_cuti`. Keluaran `json_agg` via `docker exec -i supabase-db psql -U postgres -d postgres -At -c "..."`. `set -euo pipefail`. Bila `supabase-db` tidak jalan: pesan `Docker/supabase-db mati — jalankan dulu stack Supabase` lalu exit 1.

- [ ] **Step 2: Jalankan kering**

Run: `bash /mnt/d/claude/caveman/qwrt/sinkron/sinkron-staf.sh --kering`
Expected: `staf: N baris` dengan N sama dengan `select count(*) from karyawan where level_karyawan='Staf'` (cek terpisah lewat `docker exec`). Staf tanpa saldo tetap ada di daftar staf (Review Focus 4).

- [ ] **Step 3: Tambah pengiriman**

`curl -sS -f -X POST "$CLOUD_URL/rest/v1/staf"` dengan header `apikey`, `Authorization: Bearer`, `Content-Type: application/json`, `Content-Profile: cuti_staf`, `Prefer: resolution=merge-duplicates,return=minimal`; sama untuk `hak_cuti`. Staf dikirim sebelum hak_cuti (fk). Tidak ada DELETE di skrip ini. Sesudah kirim, GET `?select=no_karyawan` dengan `Accept-Profile: cuti_staf` dan `Prefer: count=exact` lalu bandingkan header `content-range` dengan N; beda → `GAGAL: lokal N, cloud X` exit 1; sama → `OK: staf N, hak_cuti M`. Env file tidak ada atau izinnya bukan 600 → pesan jelas lalu exit 1.

- [ ] **Step 4: Jalankan sungguhan**

Run: `bash /mnt/d/claude/caveman/qwrt/sinkron/sinkron-staf.sh`
Expected: `OK: staf N, hak_cuti M`. Jalankan kedua kali → hasil sama (idempoten). Di dashboard, tabel `public` tidak bertambah baris.

- [ ] **Step 5: Commit**

```bash
git add sinkron/
git commit -m "feat(sinkron): salin staf dan hak cuti Bioku ke cloud"
```

---

### Task 3: Logika murni web

**Files:**
- Create: `web/cuti-logika.js`
- Test: `tests/cuti-logika.test.mjs`

**Interfaces:**
- Produces (global `CutiLogika` di browser, `export` untuk Node — pakai pola UMD sederhana):
  - `hitungHari(mulai: string 'YYYY-MM-DD', sampai: string) -> number | null` — null bila tidak valid atau `sampai < mulai`.
  - `saringStaf(daftar: Staf[], kata: string) -> Staf[]` — cocok tanpa beda huruf besar pada `nama`, `no_karyawan`, `nik`; kata kosong → semua.
  - `periksaPengajuan({type_cuti, mulai, sampai, sisa}) -> { ok: boolean, jumlah_hari: number|null, pesan: string }`.
  - `TIPE_CUTI = ['Tahunan','Melahirkan','Menikah','Duka','Lainnya']`.
  - `formatTanggal(iso: string) -> string` — `dd MMM yyyy` bulan Indonesia singkat (`06 Des 2026`).

- [ ] **Step 1: Tulis uji gagal**

```js
import test from 'node:test'; import assert from 'node:assert/strict';
import L from '../web/cuti-logika.js';
test('hitungHari inklusif', () => assert.equal(L.hitungHari('2026-12-01','2026-12-03'), 3));
test('hitungHari sehari', () => assert.equal(L.hitungHari('2026-12-01','2026-12-01'), 1));
test('hitungHari terbalik null', () => assert.equal(L.hitungHari('2026-12-05','2026-12-01'), null));
test('hitungHari lintas bulan', () => assert.equal(L.hitungHari('2026-11-29','2026-12-02'), 4));
test('saring nik', () => assert.deepEqual(L.saringStaf([{nama:'Ani',no_karyawan:'A1',nik:'123'},{nama:'Budi',no_karyawan:'B2',nik:'999'}],'99').map(s=>s.nama), ['Budi']));
test('saring nik null aman', () => assert.equal(L.saringStaf([{nama:'Ani',no_karyawan:'A1',nik:null}],'ani').length, 1));
test('tahunan melebihi sisa ditolak', () => assert.equal(L.periksaPengajuan({type_cuti:'Tahunan',mulai:'2026-12-01',sampai:'2026-12-05',sisa:3}).ok, false));
test('menikah tidak dibatasi sisa', () => assert.equal(L.periksaPengajuan({type_cuti:'Menikah',mulai:'2026-12-01',sampai:'2026-12-03',sisa:0}).ok, true));
test('sisa null dianggap 0', () => assert.equal(L.periksaPengajuan({type_cuti:'Tahunan',mulai:'2026-12-01',sampai:'2026-12-01',sisa:null}).ok, false));
test('tanggal terbalik ditolak', () => assert.equal(L.periksaPengajuan({type_cuti:'Duka',mulai:'2026-12-05',sampai:'2026-12-01',sisa:5}).ok, false));
test('formatTanggal', () => assert.equal(L.formatTanggal('2026-12-06'), '06 Des 2026'));
```

- [ ] **Step 2: Jalankan, pastikan gagal**

Run: `node --test tests/`
Expected: FAIL, modul `web/cuti-logika.js` tidak ditemukan.

- [ ] **Step 3: Tulis `web/cuti-logika.js`**

Hitung tanggal dengan `Date.UTC` dari pecahan string (hindari geser zona waktu). Ekspor: `module.exports`/`export default` lewat UMD supaya `import L from` di Node dan `<script src>` di browser sama-sama jalan; bila UMD menyulitkan import ESM, ganti nama uji ke `.cjs` dengan `require`.

- [ ] **Step 4: Jalankan, pastikan lulus**

Run: `node --test tests/`
Expected: 11 pass, 0 fail.

- [ ] **Step 5: Commit**

```bash
git add web/cuti-logika.js tests/
git commit -m "feat(web): logika hitung hari, saring staf, periksa saldo"
```

---

### Task 4: Halaman web

**Files:**
- Create: `web/index.html` (CSS dan struktur sidebar diambil dari `index.html` tema; konten dashboard Bioku dibuang)

**Interfaces:**
- Consumes: `CutiLogika` (Task 3); tabel/view `cuti_staf` (Task 1).
- Konstanta di HTML: `SUPABASE_URL='https://fergturaafsmuqjuamsq.supabase.co'`, `SUPABASE_ANON='<diisi saat Step 1 dari dashboard Settings → API>'` — nilai nyata, bukan placeholder, sebelum commit.
- Client: `supabase.createClient(SUPABASE_URL, SUPABASE_ANON, { db: { schema: 'cuti_staf' } })`.

- [ ] **Step 1: Kerangka + login**

Layar login (email, password, `signInWithPassword`). Sesudah login, panggil `rpc('boleh')`; false → layar "Akun ini tidak diizinkan memakai aplikasi cuti" + tombol keluar (Review Focus 5). Sidebar tiga menu: Pengajuan Cuti, Daftar Pengajuan, Data Staf. Tombol keluar.

- [ ] **Step 2: Data Staf**

Tabel staf dari `from('staf').select('*').order('nama')` + sisa tahun berjalan dari `v_saldo_cuti`; kotak cari pakai `saringStaf`; filter status (default Aktif). Sisa kosong tampil `0`.

- [ ] **Step 3: Pengajuan Cuti**

Pilih staf (kotak cari + daftar, hanya status Aktif) → tampil perusahaan, departemen, jabatan, hak/terpakai/sisa tahun dari `mulai`. Isian: tipe (`TIPE_CUTI`), mulai, sampai, jumlah hari (baca saja, dari `hitungHari`), keterangan, delegasi, no telp. Tombol Simpan dinonaktifkan selama `periksaPengajuan().ok` false dan `pesan` tampil. Simpan → `insert` lalu reset form + notifikasi + muat ulang saldo.

- [ ] **Step 4: Daftar Pengajuan**

Tabel pengajuan join `staf(nama,nik)` (fk ada dari Task 1), filter staf/tahun/status, tanggal via `formatTanggal`. Tombol Batal → `update({status:'batal'})` dengan konfirmasi di halaman (bukan `confirm()`).

- [ ] **Step 5: Uji manual di browser**

Buka `web/index.html` lewat `npx serve web` (atau `python -m http.server` di `web/`). Cek, dengan akun yang ada di `pengguna`:
1. Data Staf menampilkan N baris = hasil sinkron.
2. Buat pengajuan Tahunan 2 hari untuk satu staf → muncul di Daftar, sisa berkurang 2.
3. Batalkan → sisa kembali.
4. Isi `sampai` < `mulai` → Simpan nonaktif, ada pesan.
5. Logout, panggil REST `staf` dengan kunci anon tanpa login (`curl` + header `Accept-Profile: cuti_staf`) → `[]` atau 401, bukan data.
Hapus pengajuan uji lewat dashboard sesudahnya.

- [ ] **Step 6: Commit**

```bash
git add web/index.html
git commit -m "feat(web): halaman login, data staf, pengajuan dan daftar cuti"
```

---

### Task 5: Repo GitHub + Pages

**Files:**
- Create: `.gitignore`, `README.md`

- [ ] **Step 1: `.gitignore` dan README**

`.gitignore`: `env`, `*.env`, `node_modules/`. README: cara jalankan `cloud/001`, langkah dashboard Task 1 Step 5, cara pasang env sinkron (`mkdir -p ~/.config/cuti-staf`, salin `env.contoh`, `chmod 600`), cara jalankan sinkron, cara uji (`node --test tests/`). Tanpa email atau kunci service.

- [ ] **Step 2: Pastikan tidak ada rahasia**

Run: `git grep -nE "service_role|eyJ[a-zA-Z0-9_-]{20,}\.[a-zA-Z0-9_-]{20,}\.[a-zA-Z0-9_-]{20,}" -- . ':!web/index.html'`
Expected: tidak ada keluaran. Di `web/index.html` hanya kunci anon (cek payload JWT `role` = `anon`).

- [ ] **Step 3: Buat repo dan push (perlu persetujuan Dedi: publik/private)**

`gh repo create cuti-staf --private --source . --push` (ganti `--public` bila Dedi memilih). Pages: Settings → Pages → Deploy from branch `main`, folder `/` lalu buka `/web/`; atau atur workflow Pages bila ingin `web/` sebagai root.

- [ ] **Step 4: Uji produksi**

Buka URL Pages, ulangi cek 1–3 Task 4 Step 5. Expected: sama dengan uji lokal.

- [ ] **Step 5: Commit**

```bash
git add .gitignore README.md
git commit -m "docs: README dan gitignore"
```
