-- =====================================================================
-- MIGRASI SUPABASE V2.16 — HARDENING KEAMANAN BACKEND (BAGIAN 7)
-- Bersifat ADITIF & AMAN untuk data produksi yang sudah ada.
-- Jalankan di Supabase Dashboard -> SQL Editor setelah deploy V2.16.
-- =====================================================================

-- 1. Pastikan kolom kedaluwarsa, kategori kedalaman, dan hash perangkat tersedia
ALTER TABLE public.flood_reports
  ADD COLUMN IF NOT EXISTS expires_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS depth_category TEXT,
  ADD COLUMN IF NOT EXISTS reporter_hash TEXT;

UPDATE public.flood_reports
SET expires_at = created_at + interval '3 hours'
WHERE expires_at IS NULL;

ALTER TABLE public.flood_reports
  ALTER COLUMN expires_at SET DEFAULT (now() + interval '3 hours');

CREATE INDEX IF NOT EXISTS flood_reports_active_expires_idx
  ON public.flood_reports (expires_at DESC)
  WHERE status = 'active';

CREATE INDEX IF NOT EXISTS flood_reports_rate_limit_idx
  ON public.flood_reports (reporter_hash, created_at DESC)
  WHERE reporter_hash IS NOT NULL;

-- 2. Tabel suara unik per perangkat (1 perangkat 1 suara, dapat diubah)
CREATE TABLE IF NOT EXISTS public.flood_report_votes (
  report_id UUID NOT NULL REFERENCES public.flood_reports(id) ON DELETE CASCADE,
  actor_hash TEXT NOT NULL,
  vote TEXT NOT NULL CHECK (vote IN ('still', 'receded')),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (report_id, actor_hash)
);

-- 3. Tabel laporan konten / moderasi (tombol "Laporkan konten")
CREATE TABLE IF NOT EXISTS public.report_flags (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  report_id UUID NOT NULL REFERENCES public.flood_reports(id) ON DELETE CASCADE,
  actor_hash TEXT NOT NULL,
  reason TEXT NOT NULL CHECK (char_length(reason) <= 200),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (report_id, actor_hash)
);

-- 4. Log audit tindakan pengelola (sembunyikan, ubah, hapus)
CREATE TABLE IF NOT EXISTS public.admin_audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id UUID,
  action TEXT NOT NULL,
  target_table TEXT NOT NULL,
  target_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 5. Kunci RLS ketat pada tabel sensitif (hanya diakses lewat Cloudflare Pages Function / service_role)
ALTER TABLE public.flood_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.flood_report_votes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.report_flags ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_audit_logs ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.flood_report_votes FROM anon, authenticated;
REVOKE ALL ON public.report_flags FROM anon, authenticated;
REVOKE ALL ON public.admin_audit_logs FROM anon, authenticated;

-- 6. Izin baca per kolom untuk publik (reporter_hash TIDAK pernah bisa dibaca publik!)
--    Pengguna anonim TIDAK lagi bisa INSERT/UPDATE/DELETE langsung ke flood_reports;
--    semua laporan & suara warga wajib melalui /api/reports.
REVOKE ALL ON public.flood_reports FROM anon, authenticated;

GRANT SELECT (
  id, created_at, expires_at, location_name, latitude, longitude,
  severity, water_depth_cm, depth_category, description, photo_url,
  status, is_verified, still_flooded_count, receded_count, in_risk_zone
) ON public.flood_reports TO anon, authenticated;

-- Admin yang login (authenticated) tetap bisa meninjau/mengubah/menghapus laporan
GRANT UPDATE, DELETE ON public.flood_reports TO authenticated;

-- Hapus policy lama yang terlalu permisif untuk anonim
DROP POLICY IF EXISTS "Publik dapat mengirim laporan" ON public.flood_reports;
DROP POLICY IF EXISTS "Publik dapat vote laporan" ON public.flood_reports;
DROP POLICY IF EXISTS "Allow public insert" ON public.flood_reports;
DROP POLICY IF EXISTS "Allow public update" ON public.flood_reports;
DROP POLICY IF EXISTS "Enable insert for all users" ON public.flood_reports;
DROP POLICY IF EXISTS "Enable update for all users" ON public.flood_reports;
DROP POLICY IF EXISTS "Publik dapat membaca laporan" ON public.flood_reports;
DROP POLICY IF EXISTS "Publik dapat membaca laporan aktif atau surut terbaru" ON public.flood_reports;

CREATE POLICY "Publik membaca laporan yang masih berlaku"
  ON public.flood_reports
  FOR SELECT
  TO anon, authenticated
  USING (
    status IN ('active', 'receded')
    AND (expires_at IS NULL OR expires_at > now())
  );
