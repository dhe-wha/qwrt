do $$
declare t text;
begin
  select string_agg(type_cuti || ':' || status || ':' || jumlah_hari || ':' || jsonb_array_length(tanggal_cuti), ',' order by mulai)
    into t from cuti_staf.pengajuan_cuti where no_karyawan = 'W1';
  if t <> 'CT:draft:3:3,P21:draft:3:3,P23:batal:2:2,H2:draft:1:1' then
    raise exception 'UJI GAGAL: pemetaan web lama = %', t;
  end if;
  if (select tanggal_cuti from cuti_staf.pengajuan_cuti where no_karyawan = 'W1' and type_cuti = 'CT')
     <> '["2026-03-02","2026-03-03","2026-03-04"]'::jsonb then
    raise exception 'UJI GAGAL: tanggal_cuti CT';
  end if;
  raise notice 'UJI MIGRASI WEB LAMA LULUS: %', t;
end $$;
