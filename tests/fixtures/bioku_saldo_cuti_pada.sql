-- SALINAN APA ADANYA fungsi Bioku public.saldo_cuti_pada (diambil 2026-12-06), hanya untuk uji
-- pembanding: cuti_staf.saldo_pada harus memberi hasil yang sama untuk data yang sama.
CREATE OR REPLACE FUNCTION public.saldo_cuti_pada(p_no_karyawan text, p_tanggal date, p_abaikan bigint DEFAULT NULL::bigint, p_tipe text DEFAULT 'CT'::text)
 RETURNS TABLE(hak integer, terpakai integer, saldo integer, awal_berlaku date)
 LANGUAGE plpgsql
 STABLE
AS $function$
declare
  v_kunci text;
  sisa int[]; b_akhir date[]; b_hangus date[]; b_jumlah int[];
  n int := 0; r record; butuh int; i int;
  v_hutang int := 0;                -- cuti yang sudah dipakai di muka
  v_hak int := 0; v_saldo int := 0; v_awal date;
begin
  if p_tipe is null or p_tipe not in ('CT','CL','CP','CK') then   -- 151
    return query select 0, 0, 0, null::date;
    return;
  end if;

  select kunci into v_kunci from public.identitas_cuti
   where no_karyawan = p_no_karyawan;
  if v_kunci is null then v_kunci := 'KRY:' || p_no_karyawan; end if;

  for r in select s.jumlah, s.akhir, s.tgl_hangus
             from public.saldo_cuti_periode s
             join public.identitas_cuti i on i.no_karyawan = s.no_karyawan
            where i.kunci = v_kunci and s.tipe_cuti = p_tipe
            order by s.awal, s.periode
  loop
    n := n + 1;
    sisa[n] := r.jumlah; b_jumlah[n] := r.jumlah;
    b_akhir[n] := r.akhir;
    b_hangus[n] := coalesce(r.tgl_hangus, date '9999-12-31');     -- 151
  end loop;

  if n = 0 then
    return query select 0, 0, 0, null::date;
    return;
  end if;

  for r in select c.mulai, c.jumlah_hari,
                   least(coalesce(c.tgl_pengajuan, c.mulai), c.mulai) as tgl_cek
             from public.pengajuan_cuti c
             join public.identitas_cuti i on i.no_karyawan = c.no_karyawan
            where i.kunci = v_kunci
              and c.type_cuti = p_tipe
              and c.status <> 'batal'
              and (p_abaikan is null or c.id <> p_abaikan)
              and c.mulai is not null
              and c.mulai < p_tanggal
            order by c.mulai, c.id
  loop
    /* Aturan 2: periode yang baru matang melunasi pinjaman dulu,
       sebelum dipakai cuti berikutnya. */
    i := 1;
    while v_hutang > 0 and i <= n loop
      if sisa[i] > 0 and b_akhir[i] <= r.mulai and b_hangus[i] >= r.tgl_cek then
        if sisa[i] >= v_hutang then
          sisa[i] := sisa[i] - v_hutang; v_hutang := 0;
        else
          v_hutang := v_hutang - sisa[i]; sisa[i] := 0;
        end if;
      end if;
      i := i + 1;
    end loop;

    butuh := coalesce(r.jumlah_hari, 0);
    i := 1;
    while butuh > 0 and i <= n loop
      if sisa[i] > 0 and b_akhir[i] <= r.mulai and b_hangus[i] >= r.tgl_cek then
        if sisa[i] >= butuh then
          sisa[i] := sisa[i] - butuh; butuh := 0;
        else
          butuh := butuh - sisa[i]; sisa[i] := 0;
        end if;
      end if;
      i := i + 1;
    end loop;

    /* Aturan 1: yang tidak tertutup jadi pinjaman, BUKAN dibuang. */
    if butuh > 0 then v_hutang := v_hutang + butuh; end if;
  end loop;

  /* Pelunasan terakhir, memakai periode yang berlaku pada tanggal
     yang ditanyakan - inilah yang membuat saldo melonjak waktu
     periode baru matang, sudah dikurangi pinjaman. */
  i := 1;
  while v_hutang > 0 and i <= n loop
    if sisa[i] > 0 and b_akhir[i] <= p_tanggal and b_hangus[i] >= p_tanggal then
      if sisa[i] >= v_hutang then
        sisa[i] := sisa[i] - v_hutang; v_hutang := 0;
      else
        v_hutang := v_hutang - sisa[i]; sisa[i] := 0;
      end if;
    end if;
    i := i + 1;
  end loop;

  for i in 1..n loop
    if b_akhir[i] <= p_tanggal and b_hangus[i] >= p_tanggal then
      v_hak   := v_hak + b_jumlah[i];
      v_saldo := v_saldo + sisa[i];
      if v_awal is null then v_awal := b_akhir[i]; end if;
    end if;
  end loop;

  /* Aturan 3: pinjaman yang belum lunas tetap mengurangi, meski
     periode yang dulu dipinjami sudah hangus. */
  v_saldo := v_saldo - v_hutang;

  return query select v_hak, v_hak - v_saldo, v_saldo, v_awal;
end
$function$
;
