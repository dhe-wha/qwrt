#!/usr/bin/env bash
# Tumpukan Supabase tiruan untuk uji web di peramban, tanpa menyentuh cloud:
#   DB (supabase/postgres + cloud/001) + GoTrue (login) + PostgREST + nginx (web + /auth/v1 + /rest/v1)
# Pemakaian di WSL:
#   bash tests/e2e/tumpukan.sh naik    → http://localhost:8099/ , akun uji: pemilik@uji.local / rahasia123
#                                         akun tak terdaftar: orang@uji.local / rahasia123
#   bash tests/e2e/tumpukan.sh turun
set -euo pipefail
dir="$(cd "$(dirname "$0")" && pwd)"; root="$(cd "$dir/../.." && pwd)"
NET=cuti-e2e; SECRET="rahasia-uji-yang-panjangnya-lebih-dari-32-karakter"
IMG_DB=supabase/postgres:17.6.1.136

turun() { docker rm -f e2e-db e2e-auth e2e-rest e2e-web >/dev/null 2>&1 || true; docker network rm $NET >/dev/null 2>&1 || true; }
[ "${1:-}" = turun ] && { turun; echo "turun"; exit 0; }

jwt() { python3 - "$SECRET" "$1" <<'PY'
import sys,hmac,hashlib,base64,json
b=lambda x: base64.urlsafe_b64encode(x).rstrip(b'=').decode()
h=b(json.dumps({"alg":"HS256","typ":"JWT"}).encode()); p=b(json.dumps({"role":sys.argv[2],"iss":"supabase","exp":4102444800}).encode())
print(f"{h}.{p}."+b(hmac.new(sys.argv[1].encode(), f"{h}.{p}".encode(), hashlib.sha256).digest()))
PY
}
ANON="$(jwt anon)"; SERVICE="$(jwt service_role)"

turun
docker network create $NET >/dev/null
docker run -d --name e2e-db --network $NET -e POSTGRES_PASSWORD=uji $IMG_DB >/dev/null
for i in $(seq 1 60); do docker exec e2e-db pg_isready -U postgres -q && break; sleep 2; done
siap() { for i in $(seq 1 90); do [ "$(docker exec -e PGPASSWORD=uji "$1" psql -h 127.0.0.1 -U postgres -At -c "select pg_has_role('postgres','authenticated','member')" 2>/dev/null)" = t ] && sleep 3 && [ "$(docker exec -e PGPASSWORD=uji "$1" psql -h 127.0.0.1 -U postgres -At -c "select 1" 2>/dev/null)" = 1 ] && return 0; sleep 2; done; echo "DB $1 tidak siap"; return 1; }
siap e2e-db
docker exec e2e-db psql -q -U supabase_admin -d postgres -c "alter role authenticator with login password 'uji'; alter role supabase_auth_admin with login password 'uji';" >/dev/null

docker run -d --name e2e-auth --network $NET \
  -e GOTRUE_API_HOST=0.0.0.0 -e PORT=9999 -e API_EXTERNAL_URL=http://localhost:8099/auth/v1 \
  -e GOTRUE_DB_DRIVER=postgres -e GOTRUE_DB_DATABASE_URL="postgres://supabase_auth_admin:uji@e2e-db:5432/postgres" \
  -e GOTRUE_SITE_URL=http://localhost:8099 -e GOTRUE_JWT_SECRET="$SECRET" -e GOTRUE_JWT_EXP=3600 \
  -e GOTRUE_JWT_AUD=authenticated -e GOTRUE_JWT_DEFAULT_GROUP_NAME=authenticated -e GOTRUE_JWT_ADMIN_ROLES=service_role \
  -e GOTRUE_EXTERNAL_EMAIL_ENABLED=true -e GOTRUE_MAILER_AUTOCONFIRM=true -e GOTRUE_DISABLE_SIGNUP=true \
  supabase/gotrue:v2.189.0 >/dev/null
for i in $(seq 1 60); do docker exec e2e-db psql -U postgres -At -c "select to_regclass('auth.users') is not null and exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='auth' and proname='jwt')" 2>/dev/null | grep -q t && break; sleep 2; done

docker exec -i e2e-db psql -q -U postgres -v ON_ERROR_STOP=1 < "$root/cloud/001_skema_cuti_staf.sql" >/dev/null 2>&1 \
  || { echo "skema gagal"; docker exec -i e2e-db psql -U postgres -v ON_ERROR_STOP=1 < "$root/cloud/001_skema_cuti_staf.sql" | tail -3; exit 1; }
docker exec -i e2e-db psql -q -U postgres -v ON_ERROR_STOP=1 < "$root/cloud/003_saldo_bioku.sql" >/dev/null 2>&1 \
  || { echo "003 gagal"; exit 1; }
docker exec -i e2e-db psql -q -U postgres -v ON_ERROR_STOP=1 < "$root/cloud/004_riwayat_bioku.sql" >/dev/null 2>&1 \
  || { echo "004 gagal"; exit 1; }
docker exec -i e2e-db psql -q -U postgres -v ON_ERROR_STOP=1 < "$root/cloud/005_form_kartu_setting.sql" >/dev/null 2>&1   || { echo "005 gagal"; exit 1; }
docker exec -i e2e-db psql -q -U postgres -v ON_ERROR_STOP=1 < "$root/cloud/006_nama_kartu.sql" >/dev/null 2>&1 || { echo "006 gagal"; exit 1; }
docker exec -i e2e-db psql -q -U postgres -v ON_ERROR_STOP=1 < "$root/cloud/007_staf_web.sql" >/dev/null 2>&1 || { echo "007 gagal"; exit 1; }
docker exec -i e2e-db psql -q -U postgres -v ON_ERROR_STOP=1 < "$root/cloud/008_dokumen_staf.sql" >/dev/null 2>&1 || { echo "008 gagal"; exit 1; }
docker exec -i e2e-db psql -q -U postgres -v ON_ERROR_STOP=1 < "$root/cloud/009_hak_dokumen.sql" >/dev/null 2>&1 || { echo "009 gagal"; exit 1; }
docker exec -i e2e-db psql -q -U postgres -v ON_ERROR_STOP=1 < "$root/cloud/010_bpjs_keluarga.sql" >/dev/null 2>&1 || { echo "010 gagal"; exit 1; }
docker exec -i e2e-db psql -q -U postgres -v ON_ERROR_STOP=1 < "$root/cloud/011_staf_web_bpjs.sql" >/dev/null 2>&1 || { echo "011 gagal"; exit 1; }
docker exec -i e2e-db psql -q -U postgres -v ON_ERROR_STOP=1 < "$root/cloud/012_keluarga_web.sql" >/dev/null 2>&1 || { echo "012 gagal"; exit 1; }
docker exec -i e2e-db psql -q -U postgres -v ON_ERROR_STOP=1 < "$root/cloud/013_form_transport.sql" >/dev/null 2>&1 || { echo "013 gagal"; exit 1; }
docker exec -i e2e-db psql -q -U postgres -v ON_ERROR_STOP=1 < "$root/cloud/014_asal_rekrut_staf.sql" >/dev/null 2>&1 || { echo "014 gagal"; exit 1; }
docker exec -i e2e-db psql -q -U postgres -v ON_ERROR_STOP=1 < "$root/cloud/015_status_keluarga_staf.sql" >/dev/null 2>&1 || { echo "015 gagal"; exit 1; }
docker exec -i e2e-db psql -q -U postgres -v ON_ERROR_STOP=1 < "$root/cloud/016_keluarga_kuliah.sql" >/dev/null 2>&1 || { echo "016 gagal"; exit 1; }
docker exec -i e2e-db psql -q -U postgres -v ON_ERROR_STOP=1 < "$root/cloud/017_staf_tambah_web.sql" >/dev/null 2>&1 || { echo "017 gagal"; exit 1; }
docker exec -i e2e-db psql -q -U postgres -v ON_ERROR_STOP=1 < "$root/cloud/018_tgl_diangkat_staf.sql" >/dev/null 2>&1 || { echo "018 gagal"; exit 1; }
docker exec e2e-db psql -q -U postgres -c "insert into cuti_staf.pengguna(email) values ('pemilik@uji.local')" >/dev/null
# data uji lewat terima_sinkron (jalur yang sama dengan sinkron sungguhan)
docker exec -i e2e-db psql -q -U postgres -v ON_ERROR_STOP=1 >/dev/null <<'SQL'
select cuti_staf.terima_sinkron('{
  "tipe_cuti":[{"kode":"CT","nama":"CT - CUTI TAHUNAN"},{"kode":"CP","nama":"CP - CUTI PERJALANAN","berlaku_untuk":"Staf"},
               {"kode":"CK","nama":"CK - CUTI KOMPENSASI","berlaku_untuk":"Staf"},
               {"kode":"P21","nama":"P21 - IZIN KARYAWAN SENDIRI NIKAH","jatah_hari":3},
               {"kode":"H2","nama":"H2 - CUTI MELAHIRKAN","khusus_jk":"Perempuan"},
               {"kode":"NS","nama":"NS - KHUSUS NON STAF","berlaku_untuk":"Non Staf"}],
  "staf":[{"no_karyawan":"S001","nik":"N001","nama":"Ani Staf","perusahaan":"BJA","departemen":"Human Resource","jabatan":"Staff HR",
           "tgl_join":"2020-01-06","status":"Aktif","kunci":"KA","jk":"Perempuan","bagian_nama":"Personalia",
           "atasan_1_nama":"BUDI SANTOSO","atasan_2_nama":"kepala hrd","nik_kartu":"L001","masuk_kartu":"2019-01-01","utuh":true},
          {"no_karyawan":"S002","nik":"N002","nama":"Budi Santoso","perusahaan":"BJA","departemen":"Finance","jabatan":"Admin",
           "tgl_join":"2024-02-01","status":"Aktif","kunci":"KB","jk":"Laki-Laki","utuh":true},
          {"no_karyawan":"S003","nama":"Cici Keluar","perusahaan":"BJA","status":"Non Aktif","kunci":"KRY:S003","utuh":false},
          {"no_karyawan":"S004","nik":"N004","nama":"Dewi <b>Uji</b>","perusahaan":"BJA","status":"Aktif","kunci":"KD","jk":"Perempuan","utuh":true}],
  "saldo":[{"no_karyawan":"S001","hak":24,"terpakai":5,"sisa":19}],
  "perusahaan":[{"kode":"BJA","nama":"Biomasa Jaya Abadi"}],
  "penandatangan":[{"perusahaan":"BJA","level":"HR-GA","nama":"Askep Uji","jabatan":"Askep HRGA"},{"perusahaan":"BJA","level":"Direktur","nama":"DIREKTUR UJI","jabatan":"Direktur"}],
  "pengguna":[{"email":"pemilik@uji.local","nama":"Pemilik Uji","jabatan":"HR-GA Officer"}],
  "periode":[{"id":1,"kunci":"KA","no_karyawan":"S001","tipe_cuti":"CT","periode":1,"jumlah":12,"awal":"2024-01-16","akhir":"2025-01-15","tgl_hangus":"2027-01-15"},
             {"id":2,"kunci":"KA","no_karyawan":"S001","tipe_cuti":"CT","periode":2,"jumlah":12,"awal":"2025-01-16","akhir":"2026-01-15","tgl_hangus":"2028-01-15"},
             {"id":3,"kunci":"KA","no_karyawan":"S001","tipe_cuti":"CP","periode":2026,"jumlah":4,"awal":"2026-01-01","akhir":"2026-01-01"}],
  "riwayat":[{"id":101,"kunci":"KA","no_karyawan":"S001","tgl_pengajuan":"2025-05-12","kode_tipe":"CT","nama_tipe":"CT - CUTI TAHUNAN",
              "mulai":"2025-06-05","sampai":"2025-06-06","jumlah_hari":2,"keterangan":"Urusan keluarga","delegasi":"Budi","status":"riwayat",
              "saldo_awal":12,"sisa_saldo":10,"tanggal_cuti":["2025-06-05","2025-06-06"]},
             {"id":102,"kunci":"KA","no_karyawan":"S001","tgl_pengajuan":"2026-01-20","kode_tipe":"CT","nama_tipe":"CT - CUTI TAHUNAN",
              "mulai":"2026-02-02","sampai":"2026-02-04","jumlah_hari":3,"status":"dicetak","saldo_awal":22,"sisa_saldo":19}]
}'::jsonb);
select cuti_staf.terima_dokumen('{"dokumen":[
  {"bioku_id":501,"jenis":"F-TPCT","no_karyawan":"S001","nomor_surat":"001/F-TPCT/I/2026","tanggal_surat":"2026-01-02","tgl_dibuat":"2026-01-02","tgl_kirim":"2026-01-05","transportasi":"Darat","penginapan":"Tidak"},
  {"bioku_id":502,"jenis":"F-TSRS","no_karyawan":"S001","nomor_surat":"002/F-TSRS/I/2026","tanggal_surat":"2026-01-08","spk_mulai":"2026-01-01","spk_sampai":"2026-12-31","sewa_dari":"2026-01-01","sewa_sampai":"2026-12-31"},
  {"bioku_id":503,"jenis":"F-KCPK","no_karyawan":"S002","nomor_surat":"003/F-KCPK/III/2026","tanggal_surat":"2026-03-11","tgl_dibuat":"2026-03-11"}]}'::jsonb);

select cuti_staf.terima_bpjs('{"bpjs":[{"no_karyawan":"S001","no_bpjs_tk":"11122233344","no_bpjs_kes":"0001112223334","no_inhealth":"8001234567","status_pajak":"M1","kabupaten":"Gorontalo"},
  {"no_karyawan":"S002","no_bpjs_kes":"0009998887776"}],
  "keluarga":[{"id":11,"no_karyawan":"S001","hubungan":"Istri","urutan":1,"nama":"Ina Keluarga","jk":"Perempuan","tgl_lahir":"1991-02-03","no_bpjs_kes":"0001112223335","no_inhealth":"8001234568"},
  {"id":12,"no_karyawan":"S001","hubungan":"Anak","urutan":2,"nama":"Ali <i>Keluarga</i>","jk":"Laki-Laki","tgl_lahir":"2015-06-07"}]}'::jsonb);
SQL

docker run -d --name e2e-rest --network $NET \
  -e PGRST_DB_URI="postgres://authenticator:uji@e2e-db:5432/postgres" -e PGRST_DB_SCHEMAS="public,cuti_staf" \
  -e PGRST_DB_ANON_ROLE=anon -e PGRST_JWT_SECRET="$SECRET" -e PGRST_DB_MAX_ROWS=1000 postgrest/postgrest:v14.12 >/dev/null

conf="$(mktemp -d)"; chmod 755 "$conf"
cat > "$conf/default.conf" <<NGX
server {
  listen 80;
  location /auth/v1/ { proxy_pass http://e2e-auth:9999/; proxy_set_header Host \$host; }
  location /rest/v1/ { proxy_pass http://e2e-rest:3000/; proxy_set_header Host \$host; }
  location = /web/config.js { default_type application/javascript; alias /uji/config.js; }
  location = / { return 302 /web/; }
  location / { root /situs; index index.html; }
}
NGX
printf "window.CUTI_CONFIG = { SUPABASE_URL: 'http://localhost:8099', SUPABASE_ANON: '%s' };\n" "$ANON" > "$conf/config.js"
chmod 644 "$conf"/*
docker run -d --name e2e-web --network $NET -p 127.0.0.1:8099:80 \
  -v "$root/web:/situs/web:ro" -v "$root/pwa:/situs/pwa:ro" -v "$conf/default.conf:/etc/nginx/conf.d/default.conf:ro" -v "$conf/config.js:/uji/config.js:ro" nginx:alpine >/dev/null

for i in $(seq 1 30); do curl -sf -o /dev/null http://127.0.0.1:8099/rest/v1/ -H "apikey: $ANON" -H "Authorization: Bearer $ANON" && break; sleep 1; done
for e in pemilik@uji.local orang@uji.local; do
  curl -sf -o /dev/null -X POST http://127.0.0.1:8099/auth/v1/admin/users -H "Authorization: Bearer $SERVICE" -H "apikey: $SERVICE" \
    -H "Content-Type: application/json" -d "{\"email\":\"$e\",\"password\":\"rahasia123\",\"email_confirm\":true}" || { echo "gagal buat akun $e"; docker logs e2e-auth 2>&1 | tail -5; exit 1; }
done
echo "NAIK: http://localhost:8099/  (anon: $ANON)"
