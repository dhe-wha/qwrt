#!/usr/bin/env bash
# Semua uji SQL di database sementara (kontainer supabase/postgres; tidak menyentuh Bioku/cloud).
# Jalankan di WSL: bash tests/sql/jalankan.sh   → setiap baris harus LULUS / OK, tanpa GAGAL/ERROR.
set -uo pipefail
root="$(cd "$(dirname "$0")/../.." && pwd)"
IMG=supabase/postgres:17.6.1.136
C=cuti-uji-sql

db_baru() {
  docker rm -f $C >/dev/null 2>&1
  docker run -d --name $C -e POSTGRES_PASSWORD=uji $IMG >/dev/null
  # server sementara saat init hanya lewat socket; server final menerima TCP
  for i in $(seq 1 90); do
    [ "$(docker exec -e PGPASSWORD=uji $C psql -h 127.0.0.1 -U postgres -At -c "select pg_has_role('postgres','authenticated','member')" 2>/dev/null)" = t ] && sleep 3 && return 0
    sleep 2
  done
  echo "DB tidak siap"; exit 1
}
jalan() {  # jalan <label> <berkas...>
  local label=$1; shift
  db_baru
  local out=""
  for f in "$@"; do out+=$(docker exec -i $C psql -U postgres -v ON_ERROR_STOP=1 < "$f" 2>&1); out+=$'\n'; done
  docker rm -f $C >/dev/null
  if grep -qE "ERROR|GAGAL" <<<"$out"; then
    echo "GAGAL [$label]"; grep -E "ERROR|GAGAL" <<<"$out" | head -5; return 1
  fi
  echo "LULUS [$label] $(grep -oE '(UJI|PEMBANDING)[A-Z0-9 ]*LULUS[^"]*' <<<"$out" | tr '\n' ';')"
}
M="$root/cloud/001_skema_cuti_staf.sql $root/cloud/003_saldo_bioku.sql $root/cloud/004_riwayat_bioku.sql"
gagal=0
jalan "skema + 002" $M $root/cloud/005_form_kartu_setting.sql $root/cloud/002_uji_skema.sql || gagal=1
jalan "terima_sinkron" $M $root/cloud/005_form_kartu_setting.sql $root/tests/sql/uji_terima_sinkron.sql || gagal=1
jalan "pembanding saldo Bioku" $M $root/cloud/005_form_kartu_setting.sql $root/tests/fixtures/bioku_saldo_cuti_pada.sql $root/tests/sql/uji_saldo_pembanding.sql || gagal=1
jalan "006 pengguna & penandatangan" $M $root/cloud/005_form_kartu_setting.sql $root/cloud/006_nama_kartu.sql $root/tests/sql/uji_006.sql || gagal=1
jalan "terima_sinkron sesudah 006" $M $root/cloud/005_form_kartu_setting.sql $root/cloud/006_nama_kartu.sql $root/tests/sql/uji_terima_sinkron.sql || gagal=1
jalan "007 staf_web" $M $root/cloud/005_form_kartu_setting.sql $root/cloud/006_nama_kartu.sql $root/cloud/007_staf_web.sql $root/tests/sql/uji_007.sql || gagal=1
jalan "008 dokumen_staf" $M $root/cloud/005_form_kartu_setting.sql $root/cloud/006_nama_kartu.sql $root/cloud/007_staf_web.sql $root/cloud/008_dokumen_staf.sql $root/tests/sql/uji_008.sql || gagal=1
jalan "009 hak_dokumen" $M $root/cloud/005_form_kartu_setting.sql $root/cloud/006_nama_kartu.sql $root/cloud/007_staf_web.sql $root/cloud/008_dokumen_staf.sql $root/cloud/009_hak_dokumen.sql $root/tests/sql/uji_009.sql || gagal=1
jalan "010 bpjs & keluarga" $M $root/cloud/005_form_kartu_setting.sql $root/cloud/006_nama_kartu.sql $root/cloud/007_staf_web.sql $root/cloud/008_dokumen_staf.sql $root/cloud/009_hak_dokumen.sql $root/cloud/010_bpjs_keluarga.sql $root/tests/sql/uji_010.sql || gagal=1
jalan "011 staf_web bpjs" $M $root/cloud/005_form_kartu_setting.sql $root/cloud/006_nama_kartu.sql $root/cloud/007_staf_web.sql $root/cloud/008_dokumen_staf.sql $root/cloud/009_hak_dokumen.sql $root/cloud/010_bpjs_keluarga.sql $root/cloud/011_staf_web_bpjs.sql $root/tests/sql/uji_011.sql || gagal=1
jalan "012 keluarga_web" $M $root/cloud/005_form_kartu_setting.sql $root/cloud/006_nama_kartu.sql $root/cloud/007_staf_web.sql $root/cloud/008_dokumen_staf.sql $root/cloud/009_hak_dokumen.sql $root/cloud/010_bpjs_keluarga.sql $root/cloud/011_staf_web_bpjs.sql $root/cloud/012_keluarga_web.sql $root/tests/sql/uji_012.sql || gagal=1
S013="$root/cloud/005_form_kartu_setting.sql $root/cloud/006_nama_kartu.sql $root/cloud/007_staf_web.sql $root/cloud/008_dokumen_staf.sql $root/cloud/009_hak_dokumen.sql $root/cloud/010_bpjs_keluarga.sql $root/cloud/011_staf_web_bpjs.sql $root/cloud/012_keluarga_web.sql $root/cloud/013_form_transport.sql"
jalan "013 form transport" $M $S013 $root/tests/sql/uji_013.sql || gagal=1
# gerbang 013: dijalankan ulang harus ditolak
db_baru
for f in $M $S013; do docker exec -i $C psql -q -U postgres -v ON_ERROR_STOP=1 < "$f" >/dev/null 2>&1; done
o=$(docker exec -i $C psql -U postgres -v ON_ERROR_STOP=1 < $root/cloud/013_form_transport.sql 2>&1)
docker rm -f $C >/dev/null
grep -q '013 sudah pernah dijalankan' <<<"$o" && echo "LULUS [gerbang 013 ulang]" || { echo "GAGAL [gerbang 013 ulang]"; gagal=1; }
jalan "014 asal rekrut" $M $S013 $root/cloud/014_asal_rekrut_staf.sql $root/tests/sql/uji_014.sql || gagal=1
# gerbang 014: sebelum 013 dan dijalankan ulang harus ditolak
db_baru
for f in $M $S013 $root/cloud/014_asal_rekrut_staf.sql; do docker exec -i $C psql -q -U postgres -v ON_ERROR_STOP=1 < "$f" >/dev/null 2>&1; done
o=$(docker exec -i $C psql -U postgres -v ON_ERROR_STOP=1 < $root/cloud/014_asal_rekrut_staf.sql 2>&1)
docker rm -f $C >/dev/null
grep -q '014 sudah pernah dijalankan' <<<"$o" && echo "LULUS [gerbang 014 ulang]" || { echo "GAGAL [gerbang 014 ulang]"; gagal=1; }
S014="$S013 $root/cloud/014_asal_rekrut_staf.sql"
jalan "015 status keluarga" $M $S014 $root/cloud/015_status_keluarga_staf.sql $root/tests/sql/uji_015.sql || gagal=1
db_baru
for f in $M $S014 $root/cloud/015_status_keluarga_staf.sql; do docker exec -i $C psql -q -U postgres -v ON_ERROR_STOP=1 < "$f" >/dev/null 2>&1; done
o=$(docker exec -i $C psql -U postgres -v ON_ERROR_STOP=1 < $root/cloud/015_status_keluarga_staf.sql 2>&1)
docker rm -f $C >/dev/null
grep -q '015 sudah pernah dijalankan' <<<"$o" && echo "LULUS [gerbang 015 ulang]" || { echo "GAGAL [gerbang 015 ulang]"; gagal=1; }
S015="$S014 $root/cloud/015_status_keluarga_staf.sql"
jalan "016 keluarga kuliah" $M $S015 $root/cloud/016_keluarga_kuliah.sql $root/tests/sql/uji_016.sql || gagal=1
db_baru
for f in $M $S015 $root/cloud/016_keluarga_kuliah.sql; do docker exec -i $C psql -q -U postgres -v ON_ERROR_STOP=1 < "$f" >/dev/null 2>&1; done
o=$(docker exec -i $C psql -U postgres -v ON_ERROR_STOP=1 < $root/cloud/016_keluarga_kuliah.sql 2>&1)
docker rm -f $C >/dev/null
grep -q '016 sudah pernah dijalankan' <<<"$o" && echo "LULUS [gerbang 016 ulang]" || { echo "GAGAL [gerbang 016 ulang]"; gagal=1; }
S016="$S015 $root/cloud/016_keluarga_kuliah.sql"
jalan "017 tambah staf web" $M $S016 $root/cloud/017_staf_tambah_web.sql $root/tests/sql/uji_017.sql || gagal=1
db_baru
for f in $M $S016 $root/cloud/017_staf_tambah_web.sql; do docker exec -i $C psql -q -U postgres -v ON_ERROR_STOP=1 < "$f" >/dev/null 2>&1; done
o=$(docker exec -i $C psql -U postgres -v ON_ERROR_STOP=1 < $root/cloud/017_staf_tambah_web.sql 2>&1)
docker rm -f $C >/dev/null
grep -q '017 sudah pernah dijalankan' <<<"$o" && echo "LULUS [gerbang 017 ulang]" || { echo "GAGAL [gerbang 017 ulang]"; gagal=1; }
S017="$S016 $root/cloud/017_staf_tambah_web.sql"
jalan "018 tgl pengangkatan" $M $S017 $root/cloud/018_tgl_diangkat_staf.sql $root/tests/sql/uji_018.sql || gagal=1
db_baru
for f in $M $S017 $root/cloud/018_tgl_diangkat_staf.sql; do docker exec -i $C psql -q -U postgres -v ON_ERROR_STOP=1 < "$f" >/dev/null 2>&1; done
o=$(docker exec -i $C psql -U postgres -v ON_ERROR_STOP=1 < $root/cloud/018_tgl_diangkat_staf.sql 2>&1)
docker rm -f $C >/dev/null
grep -q '018 sudah pernah dijalankan' <<<"$o" && echo "LULUS [gerbang 018 ulang]" || { echo "GAGAL [gerbang 018 ulang]"; gagal=1; }
jalan "migrasi web lama" $M $root/tests/sql/isi_web_lama.sql $root/cloud/005_form_kartu_setting.sql $root/tests/sql/cek_web_lama.sql || gagal=1
# gerbang: harus ditolak
db_baru
for f in $M $root/tests/sql/isi_web_lainnya.sql; do docker exec -i $C psql -q -U postgres -v ON_ERROR_STOP=1 < "$f" >/dev/null 2>&1; done
o=$(docker exec -i $C psql -U postgres -v ON_ERROR_STOP=1 < $root/cloud/005_form_kartu_setting.sql 2>&1)
docker rm -f $C >/dev/null
grep -q 'bertipe "Lainnya"' <<<"$o" && echo "LULUS [gerbang Lainnya]" || { echo "GAGAL [gerbang Lainnya]"; gagal=1; }
[ $gagal -eq 0 ] && echo "SEMUA UJI SQL LULUS" || exit 1
