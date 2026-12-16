-- Migrasi Aditif V2.15 (Tahap B4: Notifikasi Bot Telegram + AI Gemini)
-- Aman dijalankan di Supabase SQL Editor tanpa mengubah atau menghapus tabel lama.

create table if not exists public.telegram_subscriptions (
  id uuid primary key default gen_random_uuid(),
  telegram_chat_id bigint not null,
  first_name text check (char_length(first_name) <= 80),
  label text not null default 'Lokasi Utama' check (char_length(label) <= 40),
  -- Koordinat dibulatkan ke 3 desimal (~100 m) demi privasi warga (sesuai B4)
  latitude double precision not null check (latitude between -3.2 and -2.8),
  longitude double precision not null check (longitude between 104.5 and 105.0),
  radius_km integer not null default 2 check (radius_km in (1, 2, 5)),
  notify_reports boolean not null default true,
  notify_bmkg boolean not null default true,
  notify_model boolean not null default false,
  is_paused boolean not null default false,
  last_notified_at timestamptz,
  last_event_key text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists telegram_subscriptions_chat_idx
  on public.telegram_subscriptions (telegram_chat_id);

create index if not exists telegram_subscriptions_active_idx
  on public.telegram_subscriptions (is_paused)
  where is_paused = false;

-- State sementara untuk percakapan 2 langkah di Telegram (mis. pilih radius setelah kirim lokasi)
create table if not exists public.telegram_pending_setup (
  telegram_chat_id bigint primary key,
  first_name text,
  latitude double precision,
  longitude double precision,
  label text default 'Lokasi Utama',
  updated_at timestamptz not null default now()
);

alter table public.telegram_subscriptions enable row level security;
alter table public.telegram_pending_setup enable row level security;

-- Hanya server function (service_role) yang boleh membaca/menulis data chat_id & lokasi pelanggan
revoke all on public.telegram_subscriptions from anon, authenticated;
revoke all on public.telegram_pending_setup from anon, authenticated;
