-- =====================================================================
-- JINGOKBANYU V2.37 — LANGKAH 3: KUNCI STORAGE report-photos
-- Jalankan SETELAH langkah 2 dan setelah kirim laporan berfoto berhasil.
-- =====================================================================

BEGIN;

DO $$
DECLARE
  pol RECORD;
BEGIN
  FOR pol IN
    SELECT schemaname, tablename, policyname
    FROM pg_policies
    WHERE schemaname = 'storage'
      AND tablename = 'objects'
      AND (
        coalesce(qual, '') ILIKE '%report-photos%'
        OR coalesce(with_check, '') ILIKE '%report-photos%'
        OR policyname ILIKE '%foto%'
      )
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON %I.%I;', pol.policyname, pol.schemaname, pol.tablename);
  END LOOP;
END
$$;

-- Pertahankan bucket publik untuk direct image URL, sambil membatasi ukuran & MIME di level bucket
UPDATE storage.buckets
SET
  public = true,
  file_size_limit = 5242880, -- 5 MB
  allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp']
WHERE id = 'report-photos';

COMMIT;
