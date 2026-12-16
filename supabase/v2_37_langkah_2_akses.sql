-- =====================================================================
-- JINGOKBANYU V2.37 — LANGKAH 2: KUNCI AKSES DATABASE (RLS, GRANT, ADMIN)
-- Jalankan SETELAH kode V2.37 live, kirim laporan berhasil, akun Anda sudah diberi
-- role admin, dan Anda sudah logout + login ulang.
-- =====================================================================

BEGIN;

-- ---------------------------------------------------------------------
-- 1. Pastikan RLS aktif di semua 8 tabel aplikasi
-- ---------------------------------------------------------------------
ALTER TABLE public.flood_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.risk_layers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.flood_report_votes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.report_flags ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.telegram_subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.telegram_pending_setup ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bmkg_alert_cache ENABLE ROW LEVEL SECURITY;

-- ---------------------------------------------------------------------
-- 2. Hapus SEMUA policy lama di flood_reports, risk_layers, DAN
--    seluruh 6 tabel privat secara dinamis berdasarkan pg_policies live
--    (tidak hanya mengandalkan REVOKE; hapus policy permisif hingga bersih)
-- ---------------------------------------------------------------------
DO $$
DECLARE
  pol RECORD;
BEGIN
  FOR pol IN
    SELECT schemaname, tablename, policyname
    FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename IN (
        'flood_reports',
        'risk_layers',
        'flood_report_votes',
        'report_flags',
        'admin_audit_logs',
        'telegram_subscriptions',
        'telegram_pending_setup',
        'bmkg_alert_cache'
      )
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON %I.%I;', pol.policyname, pol.schemaname, pol.tablename);
  END LOOP;
END
$$;

-- ---------------------------------------------------------------------
-- 3. Perbaiki data lama expires_at IS NULL agar tidak tampil selamanya
-- ---------------------------------------------------------------------
UPDATE public.flood_reports
SET expires_at = created_at + interval '3 hours'
WHERE expires_at IS NULL;

ALTER TABLE public.flood_reports
  ALTER COLUMN expires_at SET DEFAULT (now() + interval '3 hours'),
  ALTER COLUMN expires_at SET NOT NULL;

-- ---------------------------------------------------------------------
-- 4. Kunci GRANT pada 6 tabel privat, flood_reports, dan risk_layers
-- ---------------------------------------------------------------------
REVOKE ALL ON public.flood_report_votes FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.report_flags FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.admin_audit_logs FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.telegram_subscriptions FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.telegram_pending_setup FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.bmkg_alert_cache FROM PUBLIC, anon, authenticated;

-- flood_reports: anon & authenticated hanya bisa baca 16 kolom publik (tanpa reporter_hash).
-- Tulis/ubah/hapus langsung untuk anon ditutup; hanya admin (JWT app_metadata.role = 'admin')
-- yang boleh UPDATE/DELETE via RLS. Arsip historis dibaca melalui endpoint server /api/archive.
REVOKE ALL ON public.flood_reports FROM PUBLIC, anon, authenticated;
GRANT SELECT (
  id, created_at, expires_at, location_name, latitude, longitude,
  severity, water_depth_cm, depth_category, description, photo_url,
  status, is_verified, still_flooded_count, receded_count, in_risk_zone
) ON public.flood_reports TO anon, authenticated;
GRANT UPDATE, DELETE ON public.flood_reports TO authenticated;

-- risk_layers: cabut seluruh hak tulis dari PUBLIC dan anon
REVOKE ALL ON public.risk_layers FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.risk_layers TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.risk_layers TO authenticated;

-- ---------------------------------------------------------------------
-- 5. Policy RLS ketat berbasis (select auth.jwt()) -> 'app_metadata' ->> 'role' = 'admin'
--    JANGAN pernah memakai user_metadata.
-- ---------------------------------------------------------------------

-- flood_reports: baca publik HANYA laporan aktif/surut yang belum kedaluwarsa (expires_at > now())
CREATE POLICY "flood_reports_public_select"
  ON public.flood_reports
  FOR SELECT
  TO anon, authenticated
  USING (
    status IN ('active', 'receded')
    AND expires_at > now()
  );

-- flood_reports: admin dapat membaca semua laporan (termasuk kedaluwarsa untuk moderasi)
CREATE POLICY "flood_reports_admin_select"
  ON public.flood_reports
  FOR SELECT
  TO authenticated
  USING (
    ((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin'
  );

-- flood_reports: hanya admin yang boleh UPDATE & DELETE
CREATE POLICY "flood_reports_admin_update"
  ON public.flood_reports
  FOR UPDATE
  TO authenticated
  USING (
    ((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin'
  )
  WITH CHECK (
    ((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin'
  );

CREATE POLICY "flood_reports_admin_delete"
  ON public.flood_reports
  FOR DELETE
  TO authenticated
  USING (
    ((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin'
  );

-- risk_layers: baca publik, tulis hanya untuk admin
CREATE POLICY "risk_layers_public_select"
  ON public.risk_layers
  FOR SELECT
  TO anon, authenticated
  USING (true);

CREATE POLICY "risk_layers_admin_insert"
  ON public.risk_layers
  FOR INSERT
  TO authenticated
  WITH CHECK (
    ((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin'
  );

CREATE POLICY "risk_layers_admin_update"
  ON public.risk_layers
  FOR UPDATE
  TO authenticated
  USING (
    ((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin'
  )
  WITH CHECK (
    ((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin'
  );

CREATE POLICY "risk_layers_admin_delete"
  ON public.risk_layers
  FOR DELETE
  TO authenticated
  USING (
    ((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin'
  );

-- ---------------------------------------------------------------------
-- 6. Cabut EXECUTE fungsi sensitif/kustom di schema public +
--    perbaiki DEFAULT PRIVILEGES untuk ROLE postgres agar fungsi baru
--    di masa depan TIDAK otomatis mendapat EXECUTE untuk PUBLIC/anon/authenticated
-- ---------------------------------------------------------------------
DO $$
DECLARE
  fn RECORD;
BEGIN
  FOR fn IN
    SELECT
      n.nspname AS schema_name,
      p.proname AS func_name,
      pg_get_function_identity_arguments(p.oid) AS func_args
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.prokind = 'f'
      AND NOT EXISTS (
        SELECT 1
        FROM pg_depend d
        WHERE d.objid = p.oid
          AND d.deptype = 'e'
      )
  LOOP
    EXECUTE format(
      'REVOKE EXECUTE ON FUNCTION %I.%I(%s) FROM PUBLIC, anon, authenticated;',
      fn.schema_name,
      fn.func_name,
      fn.func_args
    );
    EXECUTE format(
      'GRANT EXECUTE ON FUNCTION %I.%I(%s) TO service_role;',
      fn.schema_name,
      fn.func_name,
      fn.func_args
    );
  END LOOP;
END
$$;

-- Cabut EXECUTE bawaan milik PUBLIC untuk fungsi baru yang dibuat oleh ROLE postgres (default Supabase SQL Editor)
ALTER DEFAULT PRIVILEGES FOR ROLE postgres
  REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC, anon, authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  GRANT EXECUTE ON FUNCTIONS TO service_role;

COMMIT;
