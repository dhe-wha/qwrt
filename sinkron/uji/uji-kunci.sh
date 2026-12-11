#!/usr/bin/env bash
# Uji header otentikasi sinkron-staf.sh untuk dua format kunci Supabase, tanpa jaringan:
#   - kunci lama (JWT, "eyJ...")      → apikey + Authorization: Bearer
#   - kunci baru ("sb_secret_...")    → hanya apikey (gateway menolak kunci non-JWT sebagai Bearer)
# docker dan curl diganti tiruan yang mencatat argumen. Jalankan: bash sinkron/uji/uji-kunci.sh
set -uo pipefail
dir="$(cd "$(dirname "$0")" && pwd)"
tmp="$(mktemp -d)"; trap 'rm -rf "$tmp"' EXIT
mkdir -p "$tmp/bin"
cat > "$tmp/bin/docker" <<'SH'
#!/usr/bin/env bash
case "$1" in
  ps) echo supabase-db ;;
  exec) case "$*" in *json_build_object*) echo '{"p":{"staf":[]}}' ;; *) echo 1 ;; esac ;;
esac
SH
cat > "$tmp/bin/curl" <<'SH'
#!/usr/bin/env bash
printf '%s\n' "$@" >> "$CURL_LOG"; echo "---" >> "$CURL_LOG"
cat >/dev/null
echo "{\"tipe_cuti\": 1, \"staf\": 1, \"saldo\": 1, \"perusahaan\": 1, \"penandatangan\": 1, \"periode\": 1, \"riwayat\": ${CLOUD_JUMLAH_RIWAYAT:-1}, \"bpjs\": 1, \"keluarga\": 1}"
exit 0
SH
chmod +x "$tmp/bin/docker" "$tmp/bin/curl"

gagal=0
uji() {  # uji <kunci> <harus-ada-Authorization: ya|tidak>
  printf 'CLOUD_URL=https://contoh.supabase.co\nCLOUD_SERVICE_KEY=%s\n' "$1" > "$tmp/env"; chmod 600 "$tmp/env"
  : > "$tmp/log"
  out="$(PATH="$tmp/bin:$PATH" CURL_LOG="$tmp/log" ENV_FILE="$tmp/env" bash "$dir/../sinkron-staf.sh" 2>&1)" || { echo "GAGAL: exit≠0 untuk ${1:0:10}: $out"; gagal=1; }
  grep -q "^apikey: $1\$" "$tmp/log" || { echo "GAGAL: apikey tidak terkirim untuk ${1:0:10}"; gagal=1; }
  if grep -q "^Authorization: Bearer" "$tmp/log"; then ada=ya; else ada=tidak; fi
  [ "$ada" = "$2" ] || { echo "GAGAL: Authorization ada=$ada untuk ${1:0:10}, harus $2"; gagal=1; }
}
uji "eyJhbGciOiJIUzI1NiJ9.eyJyb2xlIjoic2VydmljZV9yb2xlIn0.abc" ya
uji "sb_secret_AbCdEf0123456789" tidak
# cloud menyimpan riwayat lebih sedikit dari yang dikirim → harus GAGAL, bukan OK
printf 'CLOUD_URL=https://contoh.supabase.co
CLOUD_SERVICE_KEY=sb_secret_X
' > "$tmp/env"; chmod 600 "$tmp/env"
out="$(PATH="$tmp/bin:$PATH" CURL_LOG="$tmp/log" CLOUD_JUMLAH_RIWAYAT=0 ENV_FILE="$tmp/env" bash "$dir/../sinkron-staf.sh" 2>&1)"; kode=$?
[ "$kode" -ne 0 ] && grep -q "^GAGAL:" <<<"$out" || { echo "GAGAL: jumlah cloud kurang tidak terdeteksi (exit $kode): $out"; gagal=1; }
grep -q "missing" <<<"$out" && { echo "GAGAL: galat sintaks di skrip: $out"; gagal=1; }
[ "$gagal" -eq 0 ] && echo "UJI KUNCI LULUS" || exit 1
