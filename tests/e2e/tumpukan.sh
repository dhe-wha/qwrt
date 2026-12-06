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
docker exec -i e2e-db psql -q -U postgres -v ON_ERROR_STOP=1 >/dev/null <<'SQL'
insert into cuti_staf.staf(no_karyawan,nik,nama,perusahaan,departemen,jabatan,tgl_join,status) values
 ('S001','N001','Ani Staf','BJA','Human Resource','Staff HR','2020-01-06','Aktif'),
 ('S002','N002','Budi Santoso','BTL','Finance','Admin','2024-02-01','Aktif'),
 ('S003',null,'Cici Keluar','IGL','Human Resource','Kasir','2019-05-05','Non Aktif'),
 ('S004','N004','Dewi <b>Uji</b>','BJA',null,null,null,'Aktif');
insert into cuti_staf.saldo_bioku(no_karyawan,hak,terpakai,sisa,awal_berlaku,hangus_berikutnya) values
 ('S001',24,13,11,'2025-01-16','2027-01-16'),('S003',12,0,12,'2025-05-05','2027-05-05');
insert into cuti_staf.pengguna values ('pemilik@uji.local');
insert into cuti_staf.riwayat_bioku(id,no_karyawan,tgl_pengajuan,kode_tipe,nama_tipe,mulai,sampai,jumlah_hari,keterangan,delegasi,status) values
 (101,'S001','2026-05-12','CT','Cuti Tahunan','2026-06-05','2026-06-06',2,'Urusan keluarga','Budi','riwayat'),
 (102,'S002','2025-11-01','CP','Cuti Panjang',null,null,0,null,null,'draft');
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
  location = /config.js { default_type application/javascript; alias /uji/config.js; }
  location / { root /web; index index.html; }
}
NGX
printf "window.CUTI_CONFIG = { SUPABASE_URL: 'http://localhost:8099', SUPABASE_ANON: '%s' };\n" "$ANON" > "$conf/config.js"
chmod 644 "$conf"/*
docker run -d --name e2e-web --network $NET -p 127.0.0.1:8099:80 \
  -v "$root/web:/web:ro" -v "$conf/default.conf:/etc/nginx/conf.d/default.conf:ro" -v "$conf/config.js:/uji/config.js:ro" nginx:alpine >/dev/null

for i in $(seq 1 30); do curl -sf -o /dev/null http://127.0.0.1:8099/rest/v1/ -H "apikey: $ANON" -H "Authorization: Bearer $ANON" && break; sleep 1; done
for e in pemilik@uji.local orang@uji.local; do
  curl -sf -o /dev/null -X POST http://127.0.0.1:8099/auth/v1/admin/users -H "Authorization: Bearer $SERVICE" -H "apikey: $SERVICE" \
    -H "Content-Type: application/json" -d "{\"email\":\"$e\",\"password\":\"rahasia123\",\"email_confirm\":true}" || { echo "gagal buat akun $e"; docker logs e2e-auth 2>&1 | tail -5; exit 1; }
done
echo "NAIK: http://localhost:8099/  (anon: $ANON)"
