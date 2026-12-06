#!/usr/bin/env bash
# Uji mode --kering sinkron-staf.sh terhadap Bioku tiruan di kontainer sementara.
# Jalankan di WSL: bash sinkron/uji/uji-kering.sh   → harus berakhir "UJI KERING LULUS"
set -uo pipefail
dir="$(cd "$(dirname "$0")" && pwd)"
docker rm -f bioku-tiruan >/dev/null 2>&1
docker run -d --name bioku-tiruan -e POSTGRES_PASSWORD=uji supabase/postgres:17.6.1.136 >/dev/null
for i in $(seq 1 60); do docker exec bioku-tiruan pg_isready -U postgres -q && break; sleep 2; done
sleep 5
docker exec -i bioku-tiruan psql -q -U postgres -d postgres -v ON_ERROR_STOP=1 < "$dir/bioku_tiruan.sql" >/dev/null
out="$(BIOKU_DB=bioku-tiruan bash "$dir/../sinkron-staf.sh" --kering 2>&1)"; kode=$?
docker rm -f bioku-tiruan >/dev/null
echo "$out"
gagal=0
cek() { if ! grep -qF -- "$1" <<<"$out"; then echo "GAGAL: tidak ada '$1'"; gagal=1; fi; }
tolak() { if grep -qF -- "$1" <<<"$out"; then echo "GAGAL: tidak boleh ada '$1'"; gagal=1; fi; }
[ "$kode" -eq 0 ] || { echo "GAGAL: exit $kode"; gagal=1; }
cek 'staf: 3 baris, hak_cuti: 2 baris'
cek '"departemen":"Human Resource"'
cek '"no_karyawan":"S002"'
cek '"nik":"N001"'
tolak 'Dodi'
tolak '3201000000000001'
tolak '0811'
[ "$gagal" -eq 0 ] && echo "UJI KERING LULUS" || exit 1
