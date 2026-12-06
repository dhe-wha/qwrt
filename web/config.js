/* Konfigurasi koneksi Supabase cloud.
   Kunci ANON aman ditaruh di sini (memang untuk peramban); akses data dijaga RLS + login.
   JANGAN pernah menaruh kunci service_role di berkas ini.
   Ambil dari: Supabase Dashboard → Project Settings → API Keys → "anon public"
   (kunci lama, diawali eyJ) atau "publishable" (kunci baru, diawali sb_publishable_). */
window.CUTI_CONFIG = {
  SUPABASE_URL: 'https://plfxxbsolmahgcteptaq.supabase.co',
  SUPABASE_ANON: 'sb_publishable_UWCLhgpAFlGAuNZB7i8xCQ_BwbqotDG',
};
