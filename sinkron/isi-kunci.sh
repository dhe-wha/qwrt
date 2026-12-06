#!/usr/bin/env bash
# Isi CLOUD_SERVICE_KEY di ~/.config/cuti-staf/env tanpa menampilkan kunci di layar.
# Pemakaian (WSL): bash isi-kunci.sh  → tempel kunci (tidak terlihat), tekan Enter.
set -euo pipefail
f="${ENV_FILE:-$HOME/.config/cuti-staf/env}"
dir="$(cd "$(dirname "$0")" && pwd)"

mkdir -p "$(dirname "$f")"
[ -f "$f" ] || cp "$dir/env.contoh" "$f"
chmod 600 "$f"

printf 'Tempel kunci secret (sb_secret_... atau eyJ...), lalu Enter. Ketikan tidak akan terlihat: '
IFS= read -rs kunci
echo
kunci="$(printf '%s' "$kunci" | tr -d '\r\n\t ')"

case "$kunci" in
  sb_secret_*|eyJ*) ;;
  sb_publishable_*) echo "Itu kunci publishable, bukan secret. Tidak disimpan." >&2; exit 1 ;;
  "") echo "Kosong. Tidak disimpan." >&2; exit 1 ;;
  *) echo "Bentuk kunci tidak dikenal (harus diawali sb_secret_ atau eyJ). Tidak disimpan." >&2; exit 1 ;;
esac

# buang baris CLOUD_SERVICE_KEY lama (berapa pun jumlahnya) dan baris yang tidak sengaja berisi kunci tertempel
grep -v -e '^CLOUD_SERVICE_KEY=' -e 'sb_secret_' "$f" > "$f.baru" || true
printf 'CLOUD_SERVICE_KEY=%s\n' "$kunci" >> "$f.baru"
chmod 600 "$f.baru"
mv "$f.baru" "$f"
unset kunci
echo "Tersimpan di $f (kunci tidak ditampilkan)."
grep -c '^CLOUD_SERVICE_KEY=.' "$f" | sed 's/^/baris kunci terisi: /'
