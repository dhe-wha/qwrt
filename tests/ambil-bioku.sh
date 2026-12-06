#!/usr/bin/env bash
# Ambil salinan kode kartu cuti ASLI dari aplikasi Bioku (di WSL) ke tests/fixtures/lokal/ untuk uji
# pembanding. Folder itu di-gitignore: kode Bioku memuat komentar dengan nama karyawan sungguhan,
# jadi tidak boleh masuk repo publik. Jalankan di WSL: bash tests/ambil-bioku.sh
set -euo pipefail
src="${BIOKU_INDEX:-$HOME/hrga-server/web/public/index.html}"
dst="$(cd "$(dirname "$0")" && pwd)/fixtures/lokal"
mkdir -p "$dst"
awal=$(grep -n '^const KARTU_DIPERIKSA' "$src" | cut -d: -f1)
akhir=$(( $(grep -n '^async function cetakKartu' "$src" | cut -d: -f1) - 1 ))
{ echo "// SALINAN dari $src baris $awal-$akhir, diambil $(date -I). JANGAN di-commit."
  sed -n "${awal},${akhir}p" "$src"; } > "$dst/bioku_kartu_asli.js"
t1=$(grep -n '^const TPL_CUTI' "$src" | cut -d: -f1)
t2=$(awk -v s="$t1" 'NR>s && /`;/ {print NR; exit}' "$src")
{ echo "// SALINAN TPL_CUTI dari $src. JANGAN di-commit."; sed -n "${t1},${t2}p" "$src"; } > "$dst/bioku_tpl_cuti.js"
wc -l "$dst"/*.js
