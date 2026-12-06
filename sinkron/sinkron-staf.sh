#!/usr/bin/env bash
# =============================================================
# Sinkron data staf dari Supabase lokal Bioku ke Supabase cloud (skema cuti_staf).
#
# Pemakaian (di WSL):
#   bash sinkron-staf.sh --kering   → hanya membaca Bioku dan mencetak jumlah, tidak mengirim
#   bash sinkron-staf.sh            → kirim (upsert) ke cloud, lalu cocokkan jumlah
#
# Arah satu jalan: Bioku → cloud. Tidak ada yang dihapus di cloud; staf yang keluar
# hanya berubah kolom status-nya, jadi pengajuan cutinya tetap utuh.
# Kunci dibaca dari ~/.config/cuti-staf/env (izin 600), tidak pernah dari repo.
# =============================================================
set -euo pipefail

KERING=0
[ "${1:-}" = "--kering" ] && KERING=1
BIOKU_DB="${BIOKU_DB:-supabase-db}"
ENV_FILE="${ENV_FILE:-$HOME/.config/cuti-staf/env}"

if ! docker ps --format '{{.Names}}' | grep -qx "$BIOKU_DB"; then
  echo "Docker/$BIOKU_DB mati — jalankan dulu stack Supabase Bioku" >&2
  exit 1
fi

psql_bioku() {
  docker exec -i "$BIOKU_DB" psql -U postgres -d postgres -At -v ON_ERROR_STOP=1 -c "$1"
}

# Kolom sengaja terbatas: tanpa no_ktp, telp, alamat, rekening, BPJS.
Q_STAF="select k.no_karyawan, k.nik, k.nama, k.perusahaan,
                coalesce(d.nama, k.departemen) as departemen,
                k.jabatan, k.tgl_join, k.status, now() as disinkron_pada
           from karyawan k
           left join departemen d on d.kode = k.departemen
          where k.level_karyawan = 'Staf'"
# Saldo cuti tahunan (CT) dihitung fungsi Bioku sendiri (periode tanggal masuk + hangus).
# Satu baris per staf; staf tanpa periode berlaku dikirim 0 supaya nilai lama di cloud tertimpa.
Q_SALDO="select k.no_karyawan,
                coalesce(b.hak, 0) as hak, coalesce(b.terpakai, 0) as terpakai, coalesce(b.sisa, 0) as sisa,
                b.awal_berlaku, b.hangus_berikutnya, now() as disinkron_pada
           from karyawan k
           left join lateral saldo_cuti_berlaku(k.no_karyawan, 'CT') b on true
          where k.level_karyawan = 'Staf'"
# Riwayat pengajuan cuti staf di Bioku, hanya untuk dilihat di web. Tanpa no_telp.
Q_RIWAYAT="select p.id, p.no_karyawan, p.tgl_pengajuan, p.type_cuti as kode_tipe,
                  coalesce(t.nama, p.type_cuti) as nama_tipe, p.mulai, p.sampai, p.jumlah_hari,
                  p.keterangan, p.delegasi, p.status, now() as disinkron_pada
             from pengajuan_cuti p
             join karyawan k on k.no_karyawan = p.no_karyawan
             left join tipe_absensi t on t.kode = p.type_cuti
            where k.level_karyawan = 'Staf'"

STAF_JSON="$(psql_bioku "select coalesce(json_agg(t order by t.nama), '[]') from ($Q_STAF) t")"
SALDO_JSON="$(psql_bioku "select coalesce(json_agg(t), '[]') from ($Q_SALDO) t")"
N_STAF="$(psql_bioku "select count(*) from ($Q_STAF) t")"
N_SALDO="$(psql_bioku "select count(*) from ($Q_SALDO) t")"
RIWAYAT_JSON="$(psql_bioku "select coalesce(json_agg(t), '[]') from ($Q_RIWAYAT) t")"
N_RIWAYAT="$(psql_bioku "select count(*) from ($Q_RIWAYAT) t")"
echo "staf: $N_STAF baris, saldo: $N_SALDO baris, riwayat: $N_RIWAYAT baris"

if [ "$KERING" -eq 1 ]; then
  echo "contoh:"
  psql_bioku "select row_to_json(t) from ($Q_STAF) t order by t.nama limit 2"
  psql_bioku "select row_to_json(t) from ($Q_SALDO) t order by t.no_karyawan limit 2"
  psql_bioku "select 'saldo: ' || count(*) filter (where sisa > 0) || ' staf punya sisa CT > 0, ' || count(*) filter (where awal_berlaku is null) || ' staf tanpa periode berlaku' from ($Q_SALDO) t"
  echo "(mode --kering: tidak ada yang dikirim)"
  exit 0
fi

# ---------- kirim ----------
if [ ! -f "$ENV_FILE" ]; then
  echo "Berkas kunci $ENV_FILE tidak ada. Lihat sinkron/env.contoh" >&2
  exit 1
fi
if [ "$(stat -c %a "$ENV_FILE")" != "600" ]; then
  echo "Izin $ENV_FILE harus 600. Jalankan: chmod 600 $ENV_FILE" >&2
  exit 1
fi
# shellcheck disable=SC1090
source "$ENV_FILE"
: "${CLOUD_URL:?CLOUD_URL kosong di $ENV_FILE}"
: "${CLOUD_SERVICE_KEY:?CLOUD_SERVICE_KEY kosong di $ENV_FILE}"
REST="${CLOUD_REST_URL:-$CLOUD_URL/rest/v1}"

# Kunci lama (JWT "eyJ...") dikirim di apikey + Authorization: Bearer.
# Kunci baru ("sb_secret_...") bukan JWT: hanya di apikey; gateway Supabase menolaknya sebagai Bearer.
OTENTIK=(-H "apikey: $CLOUD_SERVICE_KEY")
case "$CLOUD_SERVICE_KEY" in
  eyJ*) OTENTIK+=(-H "Authorization: Bearer $CLOUD_SERVICE_KEY") ;;
esac

kirim() {  # kirim <tabel> <json>
  curl -sS -f -X POST "$REST/$1" \
    "${OTENTIK[@]}" \
    -H "Content-Type: application/json" \
    -H "Content-Profile: cuti_staf" \
    -H "Prefer: resolution=merge-duplicates,return=minimal" \
    --data-binary @- <<<"$2"
}

hitung_cloud() {  # hitung_cloud <tabel> → jumlah baris di cloud
  curl -sS -f -o /dev/null -D - "$REST/$1?select=no_karyawan" \
    "${OTENTIK[@]}" \
    -H "Accept-Profile: cuti_staf" \
    -H "Range: 0-0" \
    -H "Prefer: count=exact" \
  | tr -d '\r' | awk -F/ 'tolower($0) ~ /^content-range:/ {print $2}'
}

# staf dulu: saldo_bioku punya kunci asing ke staf
[ "$N_STAF" -gt 0 ] && kirim staf "$STAF_JSON"
[ "$N_SALDO" -gt 0 ] && kirim saldo_bioku "$SALDO_JSON"
[ "$N_RIWAYAT" -gt 0 ] && kirim riwayat_bioku "$RIWAYAT_JSON"

C_STAF="$(hitung_cloud staf)"
C_SALDO="$(hitung_cloud saldo_bioku)"
C_RIWAYAT="$(hitung_cloud riwayat_bioku)"

# Cloud boleh punya lebih (staf yang sudah dihapus dari Bioku tetap disimpan), tidak boleh kurang.
if [ -z "$C_STAF" ] || [ "$C_STAF" -lt "$N_STAF" ] || [ -z "$C_SALDO" ] || [ "$C_SALDO" -lt "$N_SALDO" ] \
   || [ -z "$C_RIWAYAT" ] || [ "$C_RIWAYAT" -lt "$N_RIWAYAT" ]; then
  echo "GAGAL: lokal staf $N_STAF / saldo $N_SALDO / riwayat $N_RIWAYAT, cloud staf ${C_STAF:-?} / saldo ${C_SALDO:-?} / riwayat ${C_RIWAYAT:-?}" >&2
  exit 1
fi
echo "OK: staf $N_STAF, saldo $N_SALDO, riwayat $N_RIWAYAT (cloud: staf $C_STAF, saldo $C_SALDO, riwayat $C_RIWAYAT)"
