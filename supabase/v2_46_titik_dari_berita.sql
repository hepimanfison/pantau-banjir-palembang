-- =====================================================================
-- JINGOKBANYU V2.46 — TITIK RAWAN DIPERBARUI DARI BERITA
-- Jalankan SEBELUM deploy kode V2.46. Hanya menambah, aman diulang.
-- =====================================================================

BEGIN;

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

NOTIFY pgrst, 'reload schema';

COMMIT;
