-- Migrasi Aditif V2.22: Cache Peringatan Dini BMKG (disinkronkan tiap 15 menit via GitHub Actions)
-- Aman dijalankan di Supabase SQL Editor tanpa mengubah tabel yang sudah ada.

create table if not exists public.bmkg_alert_cache (
  id text primary key,
  payload jsonb not null,
  fetched_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.bmkg_alert_cache enable row level security;

-- Hanya Cloudflare Pages Function (service role / sb_secret) yang membaca & menulis cache ini
revoke all on public.bmkg_alert_cache from anon, authenticated;
