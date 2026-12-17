-- =====================================================================
-- SKEMA DATABASE SUPABASE AMAN (FRESH INSTALL): JINGOKBANYU V2.37
-- Seluruh policy & grant langsung dalam mode ketat (least-privilege).
-- Jalankan di Supabase Dashboard -> SQL Editor untuk instalasi baru.
-- =====================================================================

-- 1. Tabel Utama Laporan Banjir
CREATE TABLE IF NOT EXISTS public.flood_reports (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL,
  expires_at TIMESTAMPTZ DEFAULT (now() + interval '3 hours') NOT NULL,
  location_name TEXT NOT NULL,
  latitude DOUBLE PRECISION NOT NULL,
  longitude DOUBLE PRECISION NOT NULL,
  severity TEXT CHECK (severity IN ('low', 'medium', 'high')) NOT NULL,
  water_depth_cm INTEGER NOT NULL,
  depth_category TEXT,
  description TEXT,
  photo_url TEXT,
  status TEXT DEFAULT 'active' CHECK (status IN ('active', 'receded', 'hidden')) NOT NULL,
  is_verified BOOLEAN DEFAULT false NOT NULL,
  still_flooded_count INTEGER DEFAULT 1 NOT NULL,
  receded_count INTEGER DEFAULT 0 NOT NULL,
  in_risk_zone BOOLEAN DEFAULT false NOT NULL,
  pendukung INTEGER DEFAULT 0 NOT NULL,
  reporter_hash TEXT,
  ip_hash TEXT
);

CREATE INDEX IF NOT EXISTS flood_reports_active_expires_idx
  ON public.flood_reports (expires_at DESC)
  WHERE status = 'active';

CREATE INDEX IF NOT EXISTS flood_reports_rate_limit_idx
  ON public.flood_reports (reporter_hash, created_at DESC)
  WHERE reporter_hash IS NOT NULL;

-- 2. Tabel Layer Zona Risiko GeoJSON
CREATE TABLE IF NOT EXISTS public.risk_layers (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL,
  layer_name TEXT NOT NULL,
  risk_level TEXT CHECK (risk_level IN ('low', 'medium', 'high')) NOT NULL,
  geojson_data JSONB NOT NULL,
  is_active BOOLEAN DEFAULT true NOT NULL
);

-- 3. Tabel Privat (hanya diakses server Cloudflare Pages Functions via service_role)
CREATE TABLE IF NOT EXISTS public.flood_report_votes (
  report_id UUID NOT NULL REFERENCES public.flood_reports(id) ON DELETE CASCADE,
  actor_hash TEXT NOT NULL,
  ip_hash TEXT,
  vote TEXT NOT NULL CHECK (vote IN ('still', 'receded')),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (report_id, actor_hash)
);

CREATE TABLE IF NOT EXISTS public.report_flags (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  report_id UUID NOT NULL REFERENCES public.flood_reports(id) ON DELETE CASCADE,
  actor_hash TEXT NOT NULL,
  reason TEXT NOT NULL CHECK (char_length(reason) <= 200),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (report_id, actor_hash)
);

CREATE TABLE IF NOT EXISTS public.admin_audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id UUID,
  action TEXT NOT NULL,
  target_table TEXT NOT NULL,
  target_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.admin_telegram_links (
  user_id UUID PRIMARY KEY,
  chat_id BIGINT UNIQUE,
  first_name TEXT,
  code_hash TEXT,
  code_expires_at TIMESTAMPTZ,
  linked_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS public.telegram_subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  telegram_chat_id BIGINT NOT NULL,
  first_name TEXT CHECK (char_length(first_name) <= 80),
  label TEXT NOT NULL DEFAULT 'Lokasi Utama' CHECK (char_length(label) <= 40),
  latitude DOUBLE PRECISION NOT NULL CHECK (latitude BETWEEN -3.2 AND -2.8),
  longitude DOUBLE PRECISION NOT NULL CHECK (longitude BETWEEN 104.5 AND 105.0),
  radius_km INTEGER NOT NULL DEFAULT 2 CHECK (radius_km IN (1, 2, 5)),
  notify_reports BOOLEAN NOT NULL DEFAULT true,
  notify_bmkg BOOLEAN NOT NULL DEFAULT false,
  notify_model BOOLEAN NOT NULL DEFAULT true,
  is_paused BOOLEAN NOT NULL DEFAULT false,
  last_notified_at TIMESTAMPTZ,
  last_event_key TEXT,
  last_potensi_at TIMESTAMPTZ,
  bmkg_sent TEXT[] NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.telegram_pending_setup (
  telegram_chat_id BIGINT PRIMARY KEY,
  first_name TEXT,
  latitude DOUBLE PRECISION,
  longitude DOUBLE PRECISION,
  label TEXT DEFAULT 'Lokasi Utama',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.bmkg_alert_cache (
  id TEXT PRIMARY KEY,
  payload JSONB NOT NULL,
  fetched_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.rate_limit_events (
  id BIGSERIAL PRIMARY KEY,
  action TEXT NOT NULL CHECK (action IN ('create', 'vote', 'flag', 'upload')),
  subject_type TEXT NOT NULL CHECK (subject_type IN ('token', 'ip')),
  subject_hash TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS rate_limit_events_lookup_idx
  ON public.rate_limit_events (action, subject_type, subject_hash, created_at DESC);

CREATE TABLE IF NOT EXISTS public.uploaded_photos (
  file_name TEXT PRIMARY KEY,
  actor_hash TEXT,
  ip_hash TEXT,
  mime TEXT NOT NULL,
  size_bytes INTEGER NOT NULL,
  used_by_report_id UUID REFERENCES public.flood_reports(id) ON DELETE SET NULL,
  ticket_hash TEXT,
  ticket_expires_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 4. Aktifkan Realtime pada flood_reports
ALTER PUBLICATION supabase_realtime ADD TABLE public.flood_reports;

-- 5. Aktifkan RLS di semua tabel
ALTER TABLE public.flood_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.risk_layers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.flood_report_votes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.report_flags ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_telegram_links ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.telegram_subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.telegram_pending_setup ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bmkg_alert_cache ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rate_limit_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.uploaded_photos ENABLE ROW LEVEL SECURITY;

-- 6. Grant Ketat (Least Privilege)
REVOKE ALL ON public.flood_report_votes FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.report_flags FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.admin_audit_logs FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.admin_telegram_links FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.telegram_subscriptions FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.telegram_pending_setup FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.bmkg_alert_cache FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.rate_limit_events FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.uploaded_photos FROM PUBLIC, anon, authenticated;

REVOKE ALL ON public.flood_reports FROM PUBLIC, anon, authenticated;
GRANT SELECT (
  id, created_at, expires_at, location_name, latitude, longitude,
  severity, water_depth_cm, depth_category, description, photo_url,
  status, is_verified, still_flooded_count, receded_count, in_risk_zone, pendukung
) ON public.flood_reports TO anon, authenticated;
GRANT UPDATE, DELETE ON public.flood_reports TO authenticated;

REVOKE ALL ON public.risk_layers FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.risk_layers TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.risk_layers TO authenticated;

-- 7. Policy RLS Aman (tulis HANYA untuk app_metadata.role = 'admin', bukan user_metadata)
CREATE POLICY "flood_reports_public_select"
  ON public.flood_reports FOR SELECT TO anon, authenticated
  USING (status IN ('active', 'receded') AND expires_at > now());

CREATE POLICY "flood_reports_admin_select"
  ON public.flood_reports FOR SELECT TO authenticated
  USING (((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin');

CREATE POLICY "flood_reports_admin_update"
  ON public.flood_reports FOR UPDATE TO authenticated
  USING (((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin')
  WITH CHECK (((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin');

CREATE POLICY "flood_reports_admin_delete"
  ON public.flood_reports FOR DELETE TO authenticated
  USING (((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin');

CREATE POLICY "risk_layers_public_select"
  ON public.risk_layers FOR SELECT TO anon, authenticated USING (true);

CREATE POLICY "risk_layers_admin_insert"
  ON public.risk_layers FOR INSERT TO authenticated
  WITH CHECK (((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin');

CREATE POLICY "risk_layers_admin_update"
  ON public.risk_layers FOR UPDATE TO authenticated
  USING (((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin')
  WITH CHECK (((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin');

CREATE POLICY "risk_layers_admin_delete"
  ON public.risk_layers FOR DELETE TO authenticated
  USING (((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin');

-- 8. Default Privileges untuk fungsi baru di schema public
ALTER DEFAULT PRIVILEGES FOR ROLE postgres
  REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC, anon, authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  GRANT EXECUTE ON FUNCTIONS TO service_role;

-- 8b. Retensi 7 hari & hak server eksplisit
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
  public.admin_audit_logs, public.admin_telegram_links, public.telegram_subscriptions, public.telegram_pending_setup,
  public.bmkg_alert_cache, public.rate_limit_events, public.uploaded_photos
TO service_role;
GRANT USAGE, SELECT ON SEQUENCE public.rate_limit_events_id_seq TO service_role;
REVOKE ALL ON SEQUENCE public.rate_limit_events_id_seq FROM PUBLIC, anon, authenticated;

-- 9. Storage Bucket report-photos (public CDN URL, tanpa policy upload/list anon/authenticated)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('report-photos', 'report-photos', true, 5242880, ARRAY['image/jpeg', 'image/png', 'image/webp'])
ON CONFLICT (id) DO UPDATE
SET public = true,
    file_size_limit = 5242880,
    allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp'];
-- TITIK RAWAN DARI BERITA (V2.46)
-- 1. Titik baru yang disetujui (jenis 'baru') dan kabar terbaru titik lama (jenis 'kabar').
--    26 titik awal tetap di src/lib/titikRawan.js sebagai cadangan.
CREATE TABLE IF NOT EXISTS public.titik_rawan_dinamis (
  id TEXT PRIMARY KEY,
  jenis TEXT NOT NULL CHECK (jenis IN ('baru', 'kabar')),
  nama TEXT CHECK (char_length(nama) <= 90),
  latitude DOUBLE PRECISION CHECK (latitude BETWEEN -3.2 AND -2.8),
  longitude DOUBLE PRECISION CHECK (longitude BETWEEN 104.5 AND 105.0),
  kedalaman TEXT CHECK (char_length(kedalaman) <= 60),
  sifat TEXT NOT NULL DEFAULT 'kejadian' CHECK (sifat IN ('kejadian', 'daftar', 'warga')),
  media TEXT NOT NULL CHECK (char_length(media) <= 60),
  url TEXT CHECK (url LIKE 'https://%'),
  tanggal DATE NOT NULL,
  aktif BOOLEAN NOT NULL DEFAULT true,
  diperbarui_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (jenis = 'kabar' OR (nama IS NOT NULL AND latitude IS NOT NULL AND longitude IS NOT NULL))
);
ALTER TABLE public.titik_rawan_dinamis ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.titik_rawan_dinamis FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.titik_rawan_dinamis TO anon, authenticated;
DROP POLICY IF EXISTS "Publik membaca titik aktif" ON public.titik_rawan_dinamis;
CREATE POLICY "Publik membaca titik aktif" ON public.titik_rawan_dinamis
  FOR SELECT TO anon, authenticated USING (aktif);

-- 2. Antrean berita. Hanya judul dan tautan yang disimpan, bukan isi berita.
CREATE TABLE IF NOT EXISTS public.berita_dicek (
  url TEXT PRIMARY KEY,
  judul TEXT NOT NULL,
  media TEXT NOT NULL,
  terbit DATE NOT NULL,
  hasil TEXT NOT NULL DEFAULT 'baru',
  percobaan INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.berita_dicek ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.berita_dicek FROM PUBLIC, anon, authenticated;

-- 3. Usulan titik baru yang menunggu keputusan pengelola di Telegram.
CREATE TABLE IF NOT EXISTS public.titik_usulan (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  kunci TEXT NOT NULL UNIQUE,
  nama TEXT NOT NULL,
  latitude DOUBLE PRECISION,
  longitude DOUBLE PRECISION,
  kedalaman TEXT,
  sifat TEXT NOT NULL,
  media TEXT NOT NULL,
  url TEXT,
  judul TEXT,
  tanggal DATE NOT NULL,
  status TEXT NOT NULL DEFAULT 'menunggu' CHECK (status IN ('menunggu', 'ditambahkan', 'diabaikan')),
  terkirim BOOLEAN NOT NULL DEFAULT false,
  minta_lokasi_chat BIGINT,
  minta_lokasi_at TIMESTAMPTZ,
  diubah_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.titik_usulan ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.titik_usulan FROM PUBLIC, anon, authenticated;

GRANT SELECT, INSERT, UPDATE, DELETE ON
  public.titik_rawan_dinamis, public.berita_dicek, public.titik_usulan
TO service_role;

