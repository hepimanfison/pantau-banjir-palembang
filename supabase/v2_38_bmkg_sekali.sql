-- =====================================================================
-- JINGOKBANYU V2.38 — PERINGATAN BMKG DIKIRIM SEKALI PER PELANGGAN
-- Jalankan SEBELUM deploy kode V2.38. Hanya menambah satu kolom, aman diulang.
-- =====================================================================

BEGIN;

-- Daftar peringatan yang sudah dikirim ke pelanggan ini: "<nomor CAP>@<masa berlaku>" (20 terakhir)
ALTER TABLE public.telegram_subscriptions
  ADD COLUMN IF NOT EXISTS bmkg_sent TEXT[] NOT NULL DEFAULT '{}';

-- Tandai peringatan yang sudah terlanjur dikirim versi lama, supaya tidak terkirim dua kali saat pindah versi
UPDATE public.telegram_subscriptions s
SET bmkg_sent = sent.keys
FROM (
  SELECT t.id,
         array_agg(substring(a ->> 'detail_xml_url' FROM '([A-Za-z0-9_-]+)_alert\.xml') || '@' || coalesce(a ->> 'expires', '')) AS keys
  FROM public.telegram_subscriptions t
  CROSS JOIN public.bmkg_alert_cache c
  CROSS JOIN LATERAL jsonb_array_elements(c.payload -> 'alerts') a
  WHERE c.id = 'sumsel_alerts'
    AND t.last_event_key LIKE 'bmkg-%'
    AND (a ->> 'affects_palembang')::boolean
    AND (a ->> 'detail_xml_url') LIKE '%\_alert.xml'
    AND (a ->> 'pubDate')::timestamptz <= t.last_notified_at
  GROUP BY t.id
) sent
WHERE s.id = sent.id AND s.bmkg_sent = '{}';

NOTIFY pgrst, 'reload schema';

COMMIT;
