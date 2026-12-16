-- =====================================================================
-- JINGOKBANYU V2.37 — LANGKAH 1: TABEL & KOLOM APLIKASI
-- Jalankan SEBELUM deploy kode V2.37. Aman untuk situs lama yang sedang berjalan,
-- dan aman dijalankan ulang. Sudah mencakup isi migrasi V2.36.
-- =====================================================================

BEGIN;


-- 1. Perbarui CHECK constraint status flood_reports agar mendukung 'hidden'
ALTER TABLE public.flood_reports
  DROP CONSTRAINT IF EXISTS flood_reports_status_check;

ALTER TABLE public.flood_reports
  ADD CONSTRAINT flood_reports_status_check
  CHECK (status IN ('active', 'receded', 'hidden'));

-- 2. Tambah kolom ip_hash (HMAC-SHA256) pada flood_report_votes
--    untuk syarat status surut: min 2 token DAN 2 IP berbeda (retensi maks 7 hari)
ALTER TABLE public.flood_report_votes
  ADD COLUMN IF NOT EXISTS ip_hash TEXT;

-- 3. Tabel rate_limit_events berbasis database (pengganti Map memori)
--    Menyimpan hash token & HMAC IP paling lama 7 hari.
CREATE TABLE IF NOT EXISTS public.rate_limit_events (
  id BIGSERIAL PRIMARY KEY,
  action TEXT NOT NULL CHECK (action IN ('create', 'vote', 'flag', 'upload')),
  subject_type TEXT NOT NULL CHECK (subject_type IN ('token', 'ip')),
  subject_hash TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS rate_limit_events_lookup_idx
  ON public.rate_limit_events (action, subject_type, subject_hash, created_at DESC);

CREATE INDEX IF NOT EXISTS rate_limit_events_cleanup_idx
  ON public.rate_limit_events (created_at);

ALTER TABLE public.rate_limit_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.rate_limit_events FROM PUBLIC, anon, authenticated;

-- 4. Tabel uploaded_photos: registry foto sah dari /api/upload-photo
--    Mencegah penyisipan URL bebas di /api/reports dan memudahkan pembersihan foto yatim.
CREATE TABLE IF NOT EXISTS public.uploaded_photos (
  file_name TEXT PRIMARY KEY,
  actor_hash TEXT NOT NULL,
  ip_hash TEXT,
  mime TEXT NOT NULL,
  size_bytes INTEGER NOT NULL,
  used_by_report_id UUID REFERENCES public.flood_reports(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS uploaded_photos_orphan_idx
  ON public.uploaded_photos (created_at)
  WHERE used_by_report_id IS NULL;

ALTER TABLE public.uploaded_photos ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.uploaded_photos FROM PUBLIC, anon, authenticated;


-- 5. Tiket unggah foto sekali pakai (hanya hash yang disimpan, berlaku 10 menit)
ALTER TABLE public.uploaded_photos
  ADD COLUMN IF NOT EXISTS ticket_hash TEXT,
  ADD COLUMN IF NOT EXISTS ticket_expires_at TIMESTAMPTZ,
  ALTER COLUMN actor_hash DROP NOT NULL;

-- 6. Penanda jaringan pada laporan, untuk syarat notifikasi (tidak pernah publik)
ALTER TABLE public.flood_reports
  ADD COLUMN IF NOT EXISTS ip_hash TEXT;

-- Baca publik tetap per kolom, sehingga reporter_hash dan ip_hash tidak ikut terbuka
REVOKE SELECT ON public.flood_reports FROM PUBLIC, anon, authenticated;
GRANT SELECT (
  id, created_at, expires_at, location_name, latitude, longitude,
  severity, water_depth_cm, depth_category, description, photo_url,
  status, is_verified, still_flooded_count, receded_count, in_risk_zone
) ON public.flood_reports TO anon, authenticated;

-- 7. Foto lama yang belum ditinjau: pindahkan ke registry, tarik tautannya dari data publik
INSERT INTO public.uploaded_photos (file_name, mime, size_bytes, used_by_report_id, created_at)
SELECT DISTINCT ON (f.file_name) f.file_name, 'image/jpeg', 0, f.id, f.created_at
FROM (
  SELECT id, created_at, split_part(split_part(photo_url, '/report-photos/', 2), '?', 1) AS file_name
  FROM public.flood_reports
  WHERE photo_url LIKE '%/report-photos/%'
) f
WHERE f.file_name <> ''
ORDER BY f.file_name, f.created_at
ON CONFLICT (file_name) DO NOTHING;

UPDATE public.flood_reports
SET photo_url = ''
WHERE is_verified = false AND coalesce(photo_url, '') <> '';

-- 8. Retensi: hapus penanda perangkat & jaringan yang lebih tua dari 7 hari.
--    Dipanggil cron 15 menit lewat /api/telegram-dispatch (service_role).
CREATE OR REPLACE FUNCTION public.purge_old_identifiers()
RETURNS void
LANGUAGE sql
SECURITY INVOKER
SET search_path = ''
AS $$
  DELETE FROM public.rate_limit_events WHERE created_at < now() - interval '7 days';
  DELETE FROM public.flood_report_votes WHERE updated_at < now() - interval '7 days';
  UPDATE public.flood_reports SET reporter_hash = NULL, ip_hash = NULL
    WHERE created_at < now() - interval '7 days'
      AND (reporter_hash IS NOT NULL OR ip_hash IS NOT NULL);
  UPDATE public.uploaded_photos SET actor_hash = NULL, ip_hash = NULL, ticket_hash = NULL
    WHERE created_at < now() - interval '7 days'
      AND (actor_hash IS NOT NULL OR ip_hash IS NOT NULL OR ticket_hash IS NOT NULL);
  UPDATE public.report_flags SET actor_hash = 'dihapus:' || id::text
    WHERE created_at < now() - interval '7 days' AND actor_hash NOT LIKE 'dihapus:%';
  DELETE FROM public.telegram_pending_setup WHERE updated_at < now() - interval '1 day';
$$;

REVOKE ALL ON FUNCTION public.purge_old_identifiers() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.purge_old_identifiers() TO service_role;

-- 9. Hak server dibuat eksplisit, tidak bergantung pada default privileges proyek
GRANT USAGE ON SCHEMA public TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON
  public.flood_reports, public.risk_layers, public.flood_report_votes, public.report_flags,
  public.admin_audit_logs, public.telegram_subscriptions, public.telegram_pending_setup,
  public.bmkg_alert_cache, public.rate_limit_events, public.uploaded_photos
TO service_role;
GRANT USAGE, SELECT ON SEQUENCE public.rate_limit_events_id_seq TO service_role;
REVOKE ALL ON SEQUENCE public.rate_limit_events_id_seq FROM PUBLIC, anon, authenticated;

-- Minta PostgREST membaca ulang tabel, kolom, dan fungsi baru
NOTIFY pgrst, 'reload schema';

COMMIT;
