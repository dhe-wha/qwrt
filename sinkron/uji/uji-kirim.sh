#!/usr/bin/env bash
# Uji jalur kirim sinkron-staf.sh tanpa menyentuh cloud:
# Bioku tiruan + "cloud" tiruan (supabase/postgres + skema cuti_staf + PostgREST lokal).
# Jalankan di WSL: bash sinkron/uji/uji-kirim.sh   → harus berakhir "UJI KIRIM LULUS"
set -uo pipefail
dir="$(cd "$(dirname "$0")" && pwd)"
root="$dir/../.."
IMG=supabase/postgres:17.6.1.136
SECRET="rahasia-uji-yang-panjangnya-lebih-dari-32-karakter"
NET=cuti-uji-net
tmp="$(mktemp -d)"

bersih() { docker rm -f bioku-tiruan cloud-tiruan rest-tiruan >/dev/null 2>&1; docker network rm $NET >/dev/null 2>&1; rm -rf "$tmp"; }
bersih; tmp="$(mktemp -d)"
trap bersih EXIT

docker network create $NET >/dev/null
docker run -d --name bioku-tiruan -e POSTGRES_PASSWORD=uji $IMG >/dev/null
docker run -d --name cloud-tiruan --network $NET -e POSTGRES_PASSWORD=uji $IMG >/dev/null
for c in bioku-tiruan cloud-tiruan; do
  for i in $(seq 1 60); do docker exec $c pg_isready -U postgres -q && break; sleep 2; done
done
siap() { for i in $(seq 1 90); do [ "$(docker exec -e PGPASSWORD=uji "$1" psql -h 127.0.0.1 -U postgres -At -c "select pg_has_role('postgres','authenticated','member')" 2>/dev/null)" = t ] && sleep 3 && [ "$(docker exec -e PGPASSWORD=uji "$1" psql -h 127.0.0.1 -U postgres -At -c "select 1" 2>/dev/null)" = 1 ] && return 0; sleep 2; done; echo "DB $1 tidak siap"; return 1; }
siap bioku-tiruan; siap cloud-tiruan
docker exec -i bioku-tiruan psql -q -U postgres -v ON_ERROR_STOP=1 < "$dir/bioku_tiruan.sql" >/dev/null
docker exec -i cloud-tiruan psql -q -U postgres -v ON_ERROR_STOP=1 < "$root/cloud/001_skema_cuti_staf.sql" >/dev/null 2>&1
docker exec -i cloud-tiruan psql -q -U postgres -v ON_ERROR_STOP=1 < "$root/cloud/003_saldo_bioku.sql" >/dev/null 2>&1
docker exec -i cloud-tiruan psql -q -U postgres -v ON_ERROR_STOP=1 < "$root/cloud/004_riwayat_bioku.sql" >/dev/null 2>&1
docker exec cloud-tiruan psql -q -U supabase_admin -d postgres -c "alter role authenticator with login password 'uji'" >/dev/null

docker run -d --name rest-tiruan --network $NET -p 127.0.0.1:3999:3000 \
  -e PGRST_DB_URI="postgres://authenticator:uji@cloud-tiruan:5432/postgres" \
  -e PGRST_DB_SCHEMAS="public,cuti_staf" -e PGRST_DB_ANON_ROLE=anon \
  -e PGRST_JWT_SECRET="$SECRET" postgrest/postgrest:v14.12 >/dev/null
for i in $(seq 1 30); do curl -sf -o /dev/null http://127.0.0.1:3999/ && break; sleep 1; done
curl -sf -o /dev/null http://127.0.0.1:3999/ || { echo "PostgREST tiruan tidak hidup:"; docker logs rest-tiruan 2>&1 | tail -5; exit 1; }

jwt() {  # jwt <role> → token HS256
  python3 - "$SECRET" "$1" <<'PY'
import sys,hmac,hashlib,base64,json
b=lambda x: base64.urlsafe_b64encode(x).rstrip(b'=').decode()
h=b(json.dumps({"alg":"HS256","typ":"JWT"}).encode()); p=b(json.dumps({"role":sys.argv[2]}).encode())
s=b(hmac.new(sys.argv[1].encode(), f"{h}.{p}".encode(), hashlib.sha256).digest()); print(f"{h}.{p}.{s}")
PY
}
printf 'CLOUD_URL=http://127.0.0.1:3999\nCLOUD_REST_URL=http://127.0.0.1:3999\nCLOUD_SERVICE_KEY=%s\n' "$(jwt service_role)" > "$tmp/env"
chmod 644 "$tmp/env"

gagal=0
lapor() { echo "$1"; gagal=1; }

out="$(BIOKU_DB=bioku-tiruan ENV_FILE="$tmp/env" bash "$root/sinkron/sinkron-staf.sh" 2>&1)"
grep -q "harus 600" <<<"$out" || lapor "GAGAL: env berizin 644 seharusnya ditolak: $out"

chmod 600 "$tmp/env"
out="$(BIOKU_DB=bioku-tiruan ENV_FILE="$tmp/env" bash "$root/sinkron/sinkron-staf.sh" 2>&1)" || lapor "GAGAL: kirim pertama exit≠0: $out"
echo "$out"
grep -q "OK: staf 3, saldo 3, riwayat 2" <<<"$out" || lapor "GAGAL: kirim pertama"
r="$(docker exec cloud-tiruan psql -U postgres -At -c "select string_agg(id||':'||nama_tipe||':'||coalesce(mulai::text,'-'), ',' order by id) from cuti_staf.riwayat_bioku")"
[ "$r" = "101:Cuti Tahunan:2026-06-05,102:XX:-" ] || lapor "GAGAL: riwayat di cloud '$r'"
tk="$(docker exec cloud-tiruan psql -U postgres -At -c "select count(*) from information_schema.columns where table_schema='cuti_staf' and table_name='riwayat_bioku' and column_name='no_telp'")"
[ "$tk" = 0 ] || lapor "GAGAL: no_telp ikut tersalin"
v="$(docker exec cloud-tiruan psql -U postgres -At -c "select string_agg(no_karyawan||'='||sisa, ',' order by no_karyawan) from cuti_staf.v_saldo_cuti")"
[ "$v" = "S001=11,S002=0,S003=0" ] || lapor "GAGAL: sisa di cloud '$v', harus S001=11,S002=0,S003=0"

# ubah di Bioku: Budi keluar → status berubah di cloud, tidak dihapus; jalankan ulang → idempoten
docker exec bioku-tiruan psql -q -U postgres -c "update karyawan set status='Non Aktif' where no_karyawan='S002'" >/dev/null
out="$(BIOKU_DB=bioku-tiruan ENV_FILE="$tmp/env" bash "$root/sinkron/sinkron-staf.sh" 2>&1)" || lapor "GAGAL: kirim kedua exit≠0: $out"
grep -q "OK: staf 3, saldo 3, riwayat 2 (cloud: staf 3, saldo 3, riwayat 2)" <<<"$out" || lapor "GAGAL: kirim kedua tidak idempoten: $out"
st="$(docker exec cloud-tiruan psql -U postgres -At -c "select status from cuti_staf.staf where no_karyawan='S002'")"
[ "$st" = "Non Aktif" ] || lapor "GAGAL: status S002 di cloud '$st', harus 'Non Aktif'"
ktp="$(docker exec cloud-tiruan psql -U postgres -At -c "select count(*) from information_schema.columns where table_schema='cuti_staf' and column_name in ('no_ktp','telp','no_rekening')")"
[ "$ktp" = "0" ] || lapor "GAGAL: kolom pribadi ada di cloud"

# anon (kunci publik di web) tidak boleh membaca staf
anon="$(curl -s "http://127.0.0.1:3999/staf?select=nama" -H "Accept-Profile: cuti_staf" -H "Authorization: Bearer $(jwt anon)")"
grep -q "Ani" <<<"$anon" && lapor "GAGAL: anon bisa membaca staf: $anon"
echo "anon membaca staf → $anon"

[ "$gagal" -eq 0 ] && echo "UJI KIRIM LULUS" || { echo "--- log PostgREST:"; docker logs rest-tiruan 2>&1 | tail -8; exit 1; }
