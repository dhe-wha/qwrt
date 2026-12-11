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
docker exec -i cloud-tiruan psql -q -U postgres -v ON_ERROR_STOP=1 < "$root/cloud/005_form_kartu_setting.sql" >/dev/null 2>&1
docker exec -i cloud-tiruan psql -q -U postgres -v ON_ERROR_STOP=1 < "$root/cloud/006_nama_kartu.sql" >/dev/null 2>&1
docker exec -i cloud-tiruan psql -q -U postgres -v ON_ERROR_STOP=1 < "$root/cloud/007_staf_web.sql" >/dev/null 2>&1
docker exec -i cloud-tiruan psql -q -U postgres -v ON_ERROR_STOP=1 < "$root/cloud/008_dokumen_staf.sql" >/dev/null 2>&1
docker exec -i cloud-tiruan psql -q -U postgres -v ON_ERROR_STOP=1 < "$root/cloud/009_hak_dokumen.sql" >/dev/null 2>&1
docker exec -i cloud-tiruan psql -q -U postgres -v ON_ERROR_STOP=1 < "$root/cloud/010_bpjs_keluarga.sql" >/dev/null 2>&1
docker exec cloud-tiruan psql -q -U postgres -c "insert into cuti_staf.pengguna(email) values ('pemilik@uji.local')" >/dev/null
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
q() { docker exec cloud-tiruan psql -U postgres -At -c "$1"; }
out="$(BIOKU_DB=bioku-tiruan ENV_FILE="$tmp/env" bash "$root/sinkron/sinkron-staf.sh" 2>&1)" || lapor "GAGAL: kirim pertama exit≠0: $out"
echo "$out"
grep -q "OK: staf 3, saldo 3, periode 2, riwayat 3, tipe 3, perusahaan 1, penandatangan 2" <<<"$out" || lapor "GAGAL: kirim pertama"
[ "$(q "select string_agg(id::text, ',' order by id) from cuti_staf.riwayat_bioku")" = "101,102,104" ] || lapor "GAGAL: riwayat cloud $(q "select string_agg(id::text, ',' order by id) from cuti_staf.riwayat_bioku")"
K1="$(printf 'KTP:3201000000000001' | md5sum | cut -c1-32)"
[ "$(q "select string_agg(id||':'||kunci, ',' order by id) from cuti_staf.periode_bioku")" = "1:$K1,2:$K1" ] || lapor "GAGAL: periode cloud"
[ "$(q "select count(*) from cuti_staf.staf where kunci like '%3201%'")" = 0 ] || lapor "GAGAL: nomor KTP terbaca di cloud"
[ "$(q "select kunci||':'||utuh||':'||coalesce(nik_kartu,'-') from cuti_staf.staf where no_karyawan='S003'")" = "KRY:S003:false:-" ] || lapor "GAGAL: staf tanpa identitas"
[ "$(q "select string_agg(perusahaan||'|'||level||'='||nama, ',' order by level) from cuti_staf.penandatangan")" = "BJA|Direktur=Budi Tanpa Saldo,BJA|HR-GA=Ani Staf" ] || lapor "GAGAL: penandatangan"
[ "$(q "select count(*) from information_schema.columns where table_schema='cuti_staf' and column_name in ('no_ktp','telp','no_rekening','alamat')")" = 0 ] || lapor "GAGAL: kolom pribadi ada di cloud"
# saldo cloud dari periode yang tersalin (aturan Bioku): cuti nomor lama 2019-06-03 diambil sebelum periode
# 2019 matang → pinjam 2; periode 2019 hangus; cuti 2026-06-05: periode 2026 melunasi pinjaman 2 dulu, lalu dipotong 2 → 12-2-2 = 8
[ "$(q "select saldo from cuti_staf.saldo_pada('S001', date '2026-12-01', null, 'CT')")" = 8 ] || lapor "GAGAL: saldo_pada S001 $(q "select saldo from cuti_staf.saldo_pada('S001', date '2026-12-01', null, 'CT')")"

# nama "Dibuat": hanya pengguna terdaftar di cloud yang terisi; pengguna Bioku lain tidak ikut terkirim
[ "$(q "select nama||'|'||jabatan from cuti_staf.pengguna where email='pemilik@uji.local'")" = "Pemilik Uji|HR-GA Officer" ] || lapor "GAGAL: nama pengguna dari app_user"
[ "$(q "select count(*) from cuti_staf.pengguna")" = 1 ] || lapor "GAGAL: sinkron menambah pengguna"
[ "$(q "select jabatan from cuti_staf.penandatangan where level='HR-GA'")" = "Staff HR" ] || lapor "GAGAL: jabatan penandatangan"
grep -q "bpjs 3, keluarga 2" <<<"$out" || lapor "GAGAL: ringkasan bpjs/keluarga: $out"
[ "$(q "select string_agg(no_karyawan||'='||coalesce(no_bpjs_tk,'-')||'/'||coalesce(no_bpjs_kes,'-')||'/'||coalesce(no_inhealth,'-'), ',' order by no_karyawan) from cuti_staf.staf")" = "S001=11122233344/0001112223334/8001234567,S002=-/0009998887776/-,S003=-/-/-" ] || lapor "GAGAL: nomor bpjs cloud $(q "select string_agg(no_karyawan||'='||coalesce(no_bpjs_tk,'-')||'/'||coalesce(no_bpjs_kes,'-'), ',') from cuti_staf.staf")"
[ "$(q "select string_agg(id||':'||nama||':'||coalesce(no_bpjs_kes,'-')||':'||coalesce(no_inhealth,'-'), ',' order by id) from cuti_staf.keluarga_bioku")" = "11:Ina Keluarga:0001112223335:8001234568,12:Ali Keluarga:-:-" ] || lapor "GAGAL: keluarga cloud $(q "select string_agg(id||':'||nama, ',') from cuti_staf.keluarga_bioku")"
[ "$(q "select count(*) from information_schema.columns where table_schema='cuti_staf' and table_name='keluarga_bioku' and column_name in ('no_ktp','tempat_lahir')")" = 0 ] || lapor "GAGAL: kolom pribadi keluarga ada di cloud"

# impor dokumen staf: hanya F-TPCT/F-KCPK/F-TSRS milik staf, tidak batal; aman diulang
out="$(BIOKU_DB=bioku-tiruan ENV_FILE="$tmp/env" bash "$root/sinkron/impor-dokumen.sh" 2>&1)" || lapor "GAGAL: impor dokumen exit≠0: $out"
grep -q "OK: dokumen baru 3, total hasil impor di cloud 3" <<<"$out" || lapor "GAGAL: impor dokumen: $out"
[ "$(q "select string_agg(bioku_id||':'||jenis||':'||coalesce(tgl_kirim::text,'-')||':'||coalesce(sewa_dari::text,'-'), ',' order by bioku_id) from cuti_staf.dokumen_staf")" = "501:F-TPCT:2026-01-05:-,502:F-TSRS:-:-,503:F-KCPK:-:-" ]   || lapor "GAGAL: isi dokumen cloud $(q "select string_agg(bioku_id::text, ',') from cuti_staf.dokumen_staf")"
out="$(BIOKU_DB=bioku-tiruan ENV_FILE="$tmp/env" bash "$root/sinkron/impor-dokumen.sh" 2>&1)" || lapor "GAGAL: impor ulang exit≠0: $out"
grep -q "OK: dokumen baru 0, total hasil impor di cloud 3" <<<"$out" || lapor "GAGAL: impor ulang tidak idempoten: $out"

# data web tidak boleh tersentuh sinkron
q "insert into cuti_staf.pengajuan_cuti(no_karyawan, type_cuti, mulai, sampai, jumlah_hari, tanggal_cuti) values ('S001','CT','2026-12-21','2026-12-21',1,'[\"2026-12-21\"]')" >/dev/null
q "insert into cuti_staf.periode_web(kunci, tipe_cuti, jumlah, awal, akhir) values ('$K1','CT',2,'2026-01-01','2026-01-31')" >/dev/null

# di Bioku: Budi keluar, periode nomor lama dihapus, riwayat 102 dihapus → sinkron kedua
docker exec bioku-tiruan psql -q -U postgres -c "update karyawan set status='Non Aktif' where no_karyawan='S002'; delete from saldo_cuti_periode where id=2; delete from pengajuan_cuti where id=102" >/dev/null
out="$(BIOKU_DB=bioku-tiruan ENV_FILE="$tmp/env" bash "$root/sinkron/sinkron-staf.sh" 2>&1)" || lapor "GAGAL: kirim kedua exit≠0: $out"
grep -q "OK: staf 3, saldo 3, periode 1, riwayat 2" <<<"$out" || lapor "GAGAL: kirim kedua: $out"
[ "$(q "select status from cuti_staf.staf where no_karyawan='S002'")" = "Non Aktif" ] || lapor "GAGAL: status S002 tidak berubah"
[ "$(q "select count(*) from cuti_staf.periode_bioku")" = 1 ] || lapor "GAGAL: periode yang dihapus di Bioku masih ada di cloud"
[ "$(q "select count(*) from cuti_staf.pengajuan_cuti")" = 1 ] || lapor "GAGAL: pengajuan web tersentuh sinkron"
[ "$(q "select count(*) from cuti_staf.periode_web")" = 1 ] || lapor "GAGAL: periode web tersentuh sinkron"

# anon (kunci publik di web) tidak boleh membaca staf
anon="$(curl -s "http://127.0.0.1:3999/staf?select=nama" -H "Accept-Profile: cuti_staf" -H "Authorization: Bearer $(jwt anon)")"
grep -q "Ani" <<<"$anon" && lapor "GAGAL: anon bisa membaca staf: $anon"
echo "anon membaca staf → $anon"

[ "$gagal" -eq 0 ] && echo "UJI KIRIM LULUS" || { echo "--- log PostgREST:"; docker logs rest-tiruan 2>&1 | tail -8; exit 1; }
