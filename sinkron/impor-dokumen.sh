#!/usr/bin/env bash
# =============================================================
# Impor SEKALI data Monitoring Dokumen staf dari Bioku ke cloud (cuti_staf.dokumen_staf):
#   F-TPCT Transport Cuti, F-KCPK Kompensasi Cuti Panjang, F-TSRS Sewa Rumah — hanya milik staf.
# Sesudah impor, dokumen baru dicatat di web. Aman diulang: baris yang sudah ada tidak dobel
# dan tidak ditimpa (bisa sudah diubah di web). Sinkron rutin (sinkron-staf.sh) TIDAK membawa data ini.
#
# Pemakaian (di WSL, stack Bioku menyala):
#   bash impor-dokumen.sh --kering   → hanya menghitung, tidak mengirim
#   bash impor-dokumen.sh            → kirim ke cloud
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
psql_bioku() { docker exec -i "$BIOKU_DB" psql -U postgres -d postgres -At -v ON_ERROR_STOP=1 -c "$1"; }

# tanggal di kolom isi berupa teks: hanya bentuk YYYY-MM-DD yang diubah ke date, selain itu kosong
tgl() { echo "case when ($1) ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}\$' then ($1)::date end"; }
Q="select v.id as bioku_id, v.type_kode as jenis, v.no_karyawan, v.nomor_lengkap as nomor_surat, v.tanggal_surat,
          v.keterangan,
          $(tgl "v.isi->>'tgl_dibuat'") as tgl_dibuat,
          $(tgl "coalesce(v.isi->>'tgl_dikirim', v.isi->>'tgl_diajukan')") as tgl_kirim,
          nullif(v.isi->>'transportasi', '') as transportasi, nullif(v.isi->>'penginapan', '') as penginapan,
          $(tgl "v.isi->>'tgl_spk_mulai'") as spk_mulai, $(tgl "v.isi->>'tgl_spk_sampai'") as spk_sampai,
          $(tgl "v.isi->>'dari'") as sewa_dari, $(tgl "v.isi->>'sampai'") as sewa_sampai
     from v_nomor_acting v
    where v.type_kode in ('F-TPCT', 'F-KCPK', 'F-TSRS') and v.level_karyawan = 'Staf'
      and coalesce(v.status, '') <> 'batal'"

psql_bioku "select 'dokumen staf per jenis: ' || coalesce(string_agg(jenis || ' ' || n, ', ' order by jenis), '-')
              from (select jenis, count(*) n from ($Q) t group by jenis) x"
N="$(psql_bioku "select count(*) from ($Q) t")"
echo "total: $N"
if [ "$KERING" -eq 1 ]; then echo "(mode --kering: tidak ada yang dikirim)"; exit 0; fi

[ -f "$ENV_FILE" ] || { echo "Berkas kunci $ENV_FILE tidak ada." >&2; exit 1; }
[ "$(stat -c %a "$ENV_FILE")" = "600" ] || { echo "Izin $ENV_FILE harus 600." >&2; exit 1; }
# shellcheck disable=SC1090
source "$ENV_FILE"
REST="${CLOUD_REST_URL:-$CLOUD_URL/rest/v1}"
OTENTIK=(-H "apikey: $CLOUD_SERVICE_KEY")
case "$CLOUD_SERVICE_KEY" in eyJ*) OTENTIK+=(-H "Authorization: Bearer $CLOUD_SERVICE_KEY") ;; esac

PAKET="$(psql_bioku "select json_build_object('p', json_build_object('dokumen', coalesce((select json_agg(t) from ($Q) t), '[]'::json)))")"
HASIL="$(curl -sS --fail-with-body -X POST "$REST/rpc/terima_dokumen" "${OTENTIK[@]}" \
  -H "Content-Type: application/json" -H "Content-Profile: cuti_staf" --data-binary @- <<<"$PAKET")" \
  || { echo "GAGAL: cloud menolak impor: $HASIL" >&2; exit 1; }
angka() { sed -n "s/.*\"$1\"[[:space:]]*:[[:space:]]*\([0-9][0-9]*\).*/\1/p" <<<"$HASIL"; }
BARU="$(angka baru)"; TOTAL="$(angka total_impor)"
if [ -z "$TOTAL" ] || [ "$TOTAL" -lt "$N" ]; then
  echo "GAGAL: dikirim $N, di cloud baru tercatat ${TOTAL:-?} baris hasil impor (staf yang belum tersinkron dilewati — jalankan sinkron-staf.sh dulu)" >&2
  exit 1
fi
echo "OK: dokumen baru $BARU, total hasil impor di cloud $TOTAL"
