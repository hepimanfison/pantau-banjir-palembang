-- =====================================================================
-- JINGOKBANYU V2.40 — DEFAULT NOTIFIKASI: POTENSI BANJIR; BMKG JADI PILIHAN
-- Jalankan SEBELUM deploy kode V2.40. Aman diulang.
-- =====================================================================

BEGIN;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'telegram_subscriptions' AND column_name = 'last_potensi_at'
  ) THEN
    ALTER TABLE public.telegram_subscriptions ADD COLUMN last_potensi_at TIMESTAMPTZ;
    -- Hanya sekali: pelanggan lama belum pernah memilih BMKG sendiri, jadi ikut default baru.
    -- Tidak diulang saat skrip dijalankan lagi, supaya pilihan /bmkg warga tidak terhapus.
    UPDATE public.telegram_subscriptions SET notify_bmkg = false, notify_model = true;
  END IF;
END
$$;

ALTER TABLE public.telegram_subscriptions
  ALTER COLUMN notify_bmkg SET DEFAULT false,
  ALTER COLUMN notify_model SET DEFAULT true;

NOTIFY pgrst, 'reload schema';

COMMIT;
