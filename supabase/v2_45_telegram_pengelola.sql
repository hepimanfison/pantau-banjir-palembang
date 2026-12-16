-- =====================================================================
-- JINGOKBANYU V2.45 — MODERASI LEWAT TELEGRAM & LABEL DUKUNGAN OTOMATIS
-- Jalankan SEBELUM deploy kode V2.45. Hanya menambah, aman diulang.
-- =====================================================================

BEGIN;

-- 1. Akun Telegram pengelola. Kode penghubung hanya disimpan sebagai hash, berlaku 10 menit, sekali pakai.
CREATE TABLE IF NOT EXISTS public.admin_telegram_links (
  user_id UUID PRIMARY KEY,
  chat_id BIGINT UNIQUE,
  first_name TEXT,
  code_hash TEXT,
  code_expires_at TIMESTAMPTZ,
  linked_at TIMESTAMPTZ
);
ALTER TABLE public.admin_telegram_links ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.admin_telegram_links FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.admin_telegram_links TO service_role;

-- 2. Jumlah warga LAIN (beda perangkat dan beda jaringan) yang mendukung laporan. Dihitung server.
ALTER TABLE public.flood_reports
  ADD COLUMN IF NOT EXISTS pendukung INTEGER NOT NULL DEFAULT 0;
GRANT SELECT (pendukung) ON public.flood_reports TO anon, authenticated;

NOTIFY pgrst, 'reload schema';

COMMIT;
