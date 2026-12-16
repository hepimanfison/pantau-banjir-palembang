-- =====================================================================
-- MIGRASI SUPABASE TAHAP B1 & KEAMANAN (ADDITIVE - AMAN UNTUK DATA LAMA)
-- Jalankan di Supabase Dashboard -> SQL Editor setelah persetujuan pemilik
-- =====================================================================

-- 1. Tambah kolom masa berlaku laporan (default 3 jam)
ALTER TABLE public.flood_reports
  ADD COLUMN IF NOT EXISTS expires_at TIMESTAMPTZ;

UPDATE public.flood_reports
SET expires_at = created_at + interval '3 hours'
WHERE expires_at IS NULL;

ALTER TABLE public.flood_reports
  ALTER COLUMN expires_at SET DEFAULT (now() + interval '3 hours');

CREATE INDEX IF NOT EXISTS flood_reports_expires_idx
  ON public.flood_reports (expires_at DESC)
  WHERE status = 'active';

-- 2. Tabel suara unik per perangkat (1 perangkat 1 suara, boleh diubah)
CREATE TABLE IF NOT EXISTS public.flood_report_votes (
  report_id UUID NOT NULL REFERENCES public.flood_reports(id) ON DELETE CASCADE,
  actor_hash TEXT NOT NULL,
  vote TEXT NOT NULL CHECK (vote IN ('still', 'receded')),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (report_id, actor_hash)
);

ALTER TABLE public.flood_report_votes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.flood_report_votes FROM anon, authenticated;

-- 3. Batasi bacaan publik agar hanya melihat laporan yang belum kedaluwarsa
DROP POLICY IF EXISTS "Publik dapat membaca laporan" ON public.flood_reports;
CREATE POLICY "Publik dapat membaca laporan aktif atau surut terbaru"
  ON public.flood_reports
  FOR SELECT
  TO anon, authenticated
  USING (expires_at IS NULL OR expires_at > now());
