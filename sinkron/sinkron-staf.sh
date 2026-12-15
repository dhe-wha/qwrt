#!/usr/bin/env bash
# =============================================================
# Sinkron data staf dari Supabase lokal Bioku ke Supabase cloud (skema cuti_staf).
#
# Pemakaian (di WSL):
#   bash sinkron-staf.sh --kering   → hanya membaca Bioku dan mencetak jumlah, tidak mengirim
#   bash sinkron-staf.sh            → kirim ke cloud (satu transaksi), lalu cocokkan jumlah
#
# Arah satu jalan: Bioku → cloud. Dikirim sebagai SATU paket ke cuti_staf.terima_sinkron():
#  - staf, saldo_bioku, tipe_cuti di-upsert (staf yang keluar hanya berubah status)
#  - periode_bioku, riwayat_bioku, perusahaan, penandatangan DIGANTI isinya (salinan murni)
#  - data web (pengajuan_cuti, periode_web, pengaturan) tidak disentuh
# Kolom pribadi TIDAK dikirim: no_ktp, telp, alamat (hanya kabupaten, untuk Asal Rekrut), rekening, BPJS, npwp, no_kk; kunci identitas
# (berisi nomor KTP) hanya dikirim sebagai md5.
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

# Nomor staf + kunci identitas (semua nomor milik orang yang sama, termasuk nomor Non Staf lamanya).
# Kunci identitas Bioku berbentuk "KTP:<nomor KTP>" — TIDAK dikirim mentah. Yang dikirim md5-nya:
# nomor milik orang yang sama tetap tergabung, tapi nomor KTP tidak terbaca di cloud.
W_KUNCI="with sk as (
    select k.no_karyawan, coalesce(md5(i.kunci), 'KRY:' || k.no_karyawan) as kunci, (i.kunci is not null) as utuh
      from karyawan k left join identitas_cuti i on i.no_karyawan = k.no_karyawan
     where k.level_karyawan = 'Staf'),
  semua as (
    select i.no_karyawan, md5(i.kunci) as kunci from identitas_cuti i where md5(i.kunci) in (select kunci from sk)
    union select no_karyawan, kunci from sk)"

Q_STAF="select k.no_karyawan, k.nik, k.nama, k.perusahaan,
               coalesce(d.nama, k.departemen) as departemen, k.jabatan, k.tgl_join, k.status,
               sk.kunci, sk.utuh, k.jk, coalesce(b.nama, k.bagian) as bagian_nama, k.tgl_diangkat,
               a1.nama as atasan_1_nama, a2.nama as atasan_2_nama,
               lm.nik as nik_kartu, lm.masuk as masuk_kartu
          from karyawan k
          join sk on sk.no_karyawan = k.no_karyawan
          left join departemen d on d.kode = k.departemen
          left join bagian b on b.kode = k.bagian
          left join karyawan a1 on a1.no_karyawan = k.atasan_1
          left join karyawan a2 on a2.no_karyawan = k.atasan_2
          left join lateral (
                select coalesce(l.nik, l.no_karyawan) as nik, coalesce(l.tgl_diangkat, l.tgl_join) as masuk
                  from karyawan l join identitas_cuti il on il.no_karyawan = l.no_karyawan
                 where md5(il.kunci) = sk.kunci and l.level_karyawan = 'Non Staf'
                 order by l.tgl_join limit 1) lm on sk.utuh"
# Saldo CT menurut Bioku hari ini: pembanding untuk saldo yang dihitung di cloud.
Q_SALDO="select sk.no_karyawan, coalesce(b.hak, 0) as hak, coalesce(b.terpakai, 0) as terpakai,
                coalesce(b.sisa, 0) as sisa, b.awal_berlaku, b.hangus_berikutnya
           from sk left join lateral saldo_cuti_berlaku(sk.no_karyawan, 'CT') b on true"
Q_PERIODE="select s.id, semua.kunci, s.no_karyawan, s.tipe_cuti, s.periode, s.jumlah, s.awal, s.akhir,
                  s.tgl_hangus, s.catatan
             from saldo_cuti_periode s join semua on semua.no_karyawan = s.no_karyawan"
Q_RIWAYAT="select p.id, semua.kunci, p.no_karyawan, p.tgl_pengajuan, p.type_cuti as kode_tipe,
                  coalesce(t.nama, p.type_cuti) as nama_tipe, p.mulai, p.sampai, p.jumlah_hari,
                  p.keterangan, p.delegasi, p.status, p.tgl_matang, p.saldo_awal, p.sisa_saldo, p.tanggal_cuti
             from pengajuan_cuti p
             join semua on semua.no_karyawan = p.no_karyawan
             left join tipe_absensi t on t.kode = p.type_cuti"
Q_TIPE="select kode, nama, jatah_hari, berlaku_untuk, khusus_jk, aktif from tipe_absensi
         where kode in ('CT','CL','CP','CK') or jatah_hari is not null or khusus_jk is not null"
Q_PT="select kode, nama from perusahaan"
# Nomor BPJS TK (karyawan.no_jamsostek), BPJS Kesehatan (karyawan.no_bpjs), Mandiri Inhealth (staf_pribadi) + keluarga staf.
# Nilai tanpa minimal 5 angka (isian "0", "-", dll.) dianggap kosong. No KTP keluarga TIDAK dikirim.
nomor() { echo "case when regexp_replace(coalesce($1, ''), '[^0-9]', '', 'g') ~ '^[0-9]{5,}\$' then btrim($1) end"; }
# status_pajak (M0..M3/S0) & kabupaten dipakai Form Transport Cuti (migrasi 013); cloud sebelum 013 mengabaikannya.
Q_BPJS="select k.no_karyawan, $(nomor k.no_jamsostek) as no_bpjs_tk, $(nomor k.no_bpjs) as no_bpjs_kes,
               $(nomor p.no_inhealth) as no_inhealth, k.status_pajak, p.kabupaten
          from karyawan k join sk on sk.no_karyawan = k.no_karyawan
          left join staf_pribadi p on p.no_karyawan = k.no_karyawan"
Q_KELUARGA="select f.id, f.no_karyawan, f.hubungan, f.urutan, f.nama, f.jk, f.tgl_lahir,
                   $(nomor f.no_bpjs_kes) as no_bpjs_kes, $(nomor f.no_inhealth) as no_inhealth
              from staf_keluarga f join sk on sk.no_karyawan = f.no_karyawan"
Q_TTD="select distinct on (a.perusahaan, a.level_approver) a.perusahaan, a.level_approver as level, k.nama, k.jabatan
         from approver a join karyawan k on k.no_karyawan = a.no_karyawan
        where a.aktif and a.level_approver in ('HR-GA', 'Direktur')
        order by a.perusahaan, a.level_approver, k.nama"

hitung() { psql_bioku "$W_KUNCI select count(*) from ($1) t"; }
N_STAF="$(hitung "$Q_STAF")"; N_SALDO="$(hitung "$Q_SALDO")"
N_PERIODE="$(hitung "$Q_PERIODE")"; N_RIWAYAT="$(hitung "$Q_RIWAYAT")"
N_TIPE="$(hitung "$Q_TIPE")"; N_PT="$(hitung "$Q_PT")"; N_TTD="$(hitung "$Q_TTD")"
N_BPJS="$(hitung "$Q_BPJS")"; N_KEL="$(hitung "$Q_KELUARGA")"
echo "staf: $N_STAF baris, saldo: $N_SALDO baris, periode: $N_PERIODE baris, riwayat: $N_RIWAYAT baris"
echo "tipe cuti: $N_TIPE, perusahaan: $N_PT, penandatangan: $N_TTD"
echo "bpjs: $N_BPJS staf, keluarga: $N_KEL orang"

if [ "$KERING" -eq 1 ]; then
  echo "contoh:"
  psql_bioku "$W_KUNCI select row_to_json(t) from ($Q_STAF) t order by t.nama limit 2"
  psql_bioku "$W_KUNCI select row_to_json(t) from ($Q_SALDO) t order by t.no_karyawan limit 2"
  psql_bioku "$W_KUNCI select 'saldo: ' || count(*) filter (where sisa > 0) || ' staf punya sisa CT > 0, ' || count(*) filter (where awal_berlaku is null) || ' staf tanpa periode berlaku' from ($Q_SALDO) t"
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

agg() { echo "coalesce((select json_agg(t) from ($1) t), '[]'::json)"; }

# Nama "Dibuat" di kartu = pengguna web yang login: nama & peran dari app_user Bioku, dicocokkan lewat
# email. Hanya email yang SUDAH terdaftar di cloud (cuti_staf.pengguna) yang dicari dan dikirim.
EMAILS="$(curl -sS -f "$REST/pengguna?select=email" "${OTENTIK[@]}" -H "Accept-Profile: cuti_staf" \
          | grep -o '"email":"[^"]*"' | sed 's/^"email":"//; s/"$//' | tr 'A-Z' 'a-z' || true)"
# hanya bentuk email yang wajar yang masuk ke SQL (tidak ada tanda kutip yang bisa lolos)
DAFTAR_EMAIL="$(printf '%s\n' "$EMAILS" | grep -E '^[a-z0-9._%+-]+@[a-z0-9.-]+$' | sed "s/.*/'&'/" | paste -sd, - || true)"
Q_PENGGUNA="select lower(u.email) as email, u.nama, coalesce(r.nama_role, u.role_id) as jabatan
              from app_user u left join role r on r.role_id = u.role_id
             where lower(u.email) in (${DAFTAR_EMAIL:-''})"
PAKET="$(psql_bioku "$W_KUNCI select json_build_object('p', json_build_object(
  'staf', $(agg "$Q_STAF"), 'saldo', $(agg "$Q_SALDO"), 'periode', $(agg "$Q_PERIODE"),
  'riwayat', $(agg "$Q_RIWAYAT"), 'tipe_cuti', $(agg "$Q_TIPE"), 'perusahaan', $(agg "$Q_PT"),
  'penandatangan', $(agg "$Q_TTD"), 'pengguna', $(agg "$Q_PENGGUNA")))")"

HASIL="$(curl -sS --fail-with-body -X POST "$REST/rpc/terima_sinkron" \
  "${OTENTIK[@]}" \
  -H "Content-Type: application/json" \
  -H "Content-Profile: cuti_staf" \
  --data-binary @- <<<"$PAKET")" || { echo "GAGAL: cloud menolak sinkron: $HASIL" >&2; exit 1; }

angka() { sed -n "s/.*\"$1\"[[:space:]]*:[[:space:]]*\([0-9][0-9]*\).*/\1/p" <<<"$HASIL"; }
C_STAF="$(angka staf)"; C_SALDO="$(angka saldo)"; C_PERIODE="$(angka periode)"; C_RIWAYAT="$(angka riwayat)"
C_TIPE="$(angka tipe_cuti)"; C_PT="$(angka perusahaan)"; C_TTD="$(angka penandatangan)"

# Salinan murni harus SAMA persis; staf/saldo/tipe boleh lebih (yang sudah tidak ada di Bioku tetap disimpan).
salah=""
for pasang in "staf:$N_STAF:$C_STAF:>=" "saldo:$N_SALDO:$C_SALDO:>=" "tipe_cuti:$N_TIPE:$C_TIPE:>=" \
              "periode:$N_PERIODE:$C_PERIODE:=" "riwayat:$N_RIWAYAT:$C_RIWAYAT:=" \
              "perusahaan:$N_PT:$C_PT:=" "penandatangan:$N_TTD:$C_TTD:="; do
  IFS=: read -r nama lokal cloud aturan <<<"$pasang"
  if [ -z "$cloud" ]; then salah+=" $nama(cloud tidak menjawab)"; continue; fi
  if [ "$aturan" = "=" ] && [ "$cloud" -ne "$lokal" ]; then salah+=" $nama(lokal $lokal, cloud $cloud)"; fi
  if [ "$aturan" = ">=" ] && [ "$cloud" -lt "$lokal" ]; then salah+=" $nama(lokal $lokal, cloud $cloud)"; fi
done
if [ -n "$salah" ]; then
  echo "GAGAL: jumlah tidak cocok:$salah" >&2
  exit 1
fi
# ---------- BPJS, Inhealth & keluarga (sesudah staf ada di cloud) ----------
PAKET_BPJS="$(psql_bioku "$W_KUNCI select json_build_object('p', json_build_object('bpjs', $(agg "$Q_BPJS"), 'keluarga', $(agg "$Q_KELUARGA")))")"
HASIL="$(curl -sS --fail-with-body -X POST "$REST/rpc/terima_bpjs" \
  "${OTENTIK[@]}" \
  -H "Content-Type: application/json" \
  -H "Content-Profile: cuti_staf" \
  --data-binary @- <<<"$PAKET_BPJS")" || { echo "GAGAL: cloud menolak data BPJS (sudah jalankan migrasi 010?): $HASIL" >&2; exit 1; }
C_BPJS="$(angka bpjs)"; C_KEL="$(angka keluarga)"
if [ "${C_BPJS:-x}" != "$N_BPJS" ] || [ "${C_KEL:-x}" != "$N_KEL" ]; then
  echo "GAGAL: jumlah BPJS/keluarga tidak cocok: bpjs lokal $N_BPJS cloud ${C_BPJS:-?}, keluarga lokal $N_KEL cloud ${C_KEL:-?}" >&2
  exit 1
fi
echo "OK: staf $N_STAF, saldo $N_SALDO, periode $N_PERIODE, riwayat $N_RIWAYAT, tipe $N_TIPE, perusahaan $N_PT, penandatangan $N_TTD, bpjs $N_BPJS, keluarga $N_KEL"
