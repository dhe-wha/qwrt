#!/usr/bin/env bash
# Uji mode --kering sinkron-staf.sh terhadap Bioku tiruan di kontainer sementara.
# Jalankan di WSL: bash sinkron/uji/uji-kering.sh   → harus berakhir "UJI KERING LULUS"
set -uo pipefail
dir="$(cd "$(dirname "$0")" && pwd)"
docker rm -f bioku-tiruan >/dev/null 2>&1
docker run -d --name bioku-tiruan -e POSTGRES_PASSWORD=uji supabase/postgres:17.6.1.136 >/dev/null
for i in $(seq 1 60); do docker exec bioku-tiruan pg_isready -U postgres -q && break; sleep 2; done
siap() { for i in $(seq 1 90); do [ "$(docker exec -e PGPASSWORD=uji "$1" psql -h 127.0.0.1 -U postgres -At -c "select pg_has_role('postgres','authenticated','member')" 2>/dev/null)" = t ] && sleep 3 && [ "$(docker exec -e PGPASSWORD=uji "$1" psql -h 127.0.0.1 -U postgres -At -c "select 1" 2>/dev/null)" = 1 ] && return 0; sleep 2; done; echo "DB $1 tidak siap"; return 1; }
siap bioku-tiruan
docker exec -i bioku-tiruan psql -q -U postgres -d postgres -v ON_ERROR_STOP=1 < "$dir/bioku_tiruan.sql" >/dev/null
out="$(BIOKU_DB=bioku-tiruan bash "$dir/../sinkron-staf.sh" --kering 2>&1)"; kode=$?
docker rm -f bioku-tiruan >/dev/null
echo "$out"
gagal=0
cek() { if ! grep -qF -- "$1" <<<"$out"; then echo "GAGAL: tidak ada '$1'"; gagal=1; fi; }
tolak() { if grep -qF -- "$1" <<<"$out"; then echo "GAGAL: tidak boleh ada '$1'"; gagal=1; fi; }
[ "$kode" -eq 0 ] || { echo "GAGAL: exit $kode"; gagal=1; }
cek 'staf: 3 baris, saldo: 3 baris, periode: 2 baris, riwayat: 3 baris'
cek 'tipe cuti: 3, perusahaan: 1, penandatangan: 2'
cek 'bpjs: 3 staf, keluarga: 2 orang'
cek '"departemen":"Human Resource"'
cek "\"kunci\":\"$(printf 'KTP:3201000000000001' | md5sum | cut -c1-32)\",\"utuh\":true"
tolak 'KTP:'
cek '"bagian_nama":"Bagian Satu"'
cek '"atasan_1_nama":"Budi Tanpa Saldo"'
cek '"nik_kartu":"L001","masuk_kartu":"2019-01-01"'
cek '"no_karyawan":"S001","hak":24,"terpakai":13,"sisa":11,"awal_berlaku":"2025-01-16"'
tolak 'Dodi'
tolak '3201000000000001'
tolak '0811'
tolak 'Jl. Rahasia'
tolak '3201000000000077'
tolak 'Desa Rahasia'
tolak 'Kota Rahasia'
[ "$gagal" -eq 0 ] && echo "UJI KERING LULUS" || exit 1
