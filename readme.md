# JingokBanyu — Pantau Banjir Palembang

A community-driven, real-time flood monitoring and early-warning web application for Palembang, South Sumatra, Indonesia. **JingokBanyu** combines official weather alerts, Musi River tidal propagation estimates, hotspot rainfall forecasts, route flood-corridor checks, and crowdsourced citizen reporting into a lightweight, low-cost civic-tech stack.

**Live demo:** [https://pantau-banjir-palembang.pages.dev](https://www.google.com/search?q=https%3A%2F%2Fpantau-banjir-palembang.pages.dev)

## Why This Project Exists

During heavy rains and Musi River high tides, flood conditions across Palembang change quickly, leaving residents with fragmented updates across social media and chat groups. Existing public tools rarely connect official meteorological warnings, river tidal lag, and street-level citizen reports in one fast, mobile-friendly view.

JingokBanyu fills that gap with an open-source, serverless architecture (Cloudflare Pages + Supabase + Telegram Bot) built to stay fast, privacy-conscious, and affordable to operate without dedicated servers or proprietary GIS licensing.

## Key Features

- **Musi River High-Tide Overlap Warnings**: Integrates Open-Meteo Marine API sea-level data (`sea_level_height_msl`) at Muara Sungsang with an estimated +4-hour tidal propagation offset to Palembang.
- **Official Weather Alert Sync**: Periodically syncs BMKG Common Alerting Protocol (CAP) warnings every 15 minutes into a cached database table (`bmkg_alert_cache`).
- **Hotspot Rain Outlooks**: Tracks 3–12 hour upcoming rainfall status across 11 monitored flood hotspots in Palembang.
- **Crowdsourced Reporting (Web & Telegram)**: Supports community flood submissions via the web app and two-way `/lapor` reporting through a Telegram Bot using structured, deterministic templates.
- **Route Corridor Checker (`Cek Koridor Rute`)**: Checks driving routes (via Google Places with Photon fallback and OSRM polylines) against active flood reports within a 400-meter corridor.
- **Shareable Summary Cards (`Kartu Ringkasan Siap Share`)**: Generates 1080×1350 PNG summary cards designed for quick sharing on messaging apps and social media.
- **Anonymized Public Archive API**: Exposes `/api/archive` returning up to 1,000 anonymized records (14 public columns, excluding `id`, `photo_url`, `description`, and `reporter_hash`) for transparency and civic analysis.

## Architecture & Tech Stack

- **Frontend & Edge API**: Cloudflare Pages & Pages Functions (React + Vite)
- **Database & Storage**: Supabase (PostgreSQL with Row Level Security + Storage for report photos)
- **Weather & Tide Data**: BMKG CAP alerts and Open-Meteo Marine API
- **Routing & Geocoding**: OSRM polyline routing with Google Places and Photon geocoding fallback
- **Messaging Integration**: Telegram Bot API (`/lapor` community intake)
- **Bot Protection**: Cloudflare Turnstile

## Security & Anti-Abuse Design

Because public disaster-reporting apps are frequent targets for spam and misinformation, JingokBanyu enforces strict server-side protections:

- **Fail-Closed Bot Verification**: Cloudflare Turnstile validation runs server-side and returns `503` in production if the secret key is missing.
- **Database-Backed Rate Limiting**: Uses `rate_limit_events` across create, vote, flag, and upload endpoints, storing HMAC-hashed IP identifiers with a 7-day retention window.
- **Strict Row Level Security (RLS)**: Default privileges are revoked across application tables and photo storage buckets; public endpoints select only explicit non-sensitive columns.
- **Consensus & Lifecycle Controls**:
  - Active reports have a maximum lifetime of 12 hours; voting on expired or inactive reports is blocked (`409`).
  - Marking a report as `receded` requires confirmation from at least 2 distinct tokens and 2 distinct IPs.
  - Telegram `/lapor` escalation requires at least 3 distinct reporter hashes (`reporter_hash`).
- **Moderated Photo Uploads**: Photos must be registered and unused in `uploaded_photos` and explicitly marked `is_verified === true` before public display.
- **Admin Moderation & Audit Trail**: Protected `/api/admin-moderation` endpoint requiring JWT `app_metadata.role === 'admin'`, logging moderation actions (such as hiding reports) to `admin_audit_logs`.
- **Archive API Limits**: `/api/archive` is rate-limited to 30 requests/minute/IP and caps responses at 1,000 anonymized rows.

## Getting Started

### Prerequisites

- Node.js 18+ and npm
- A Supabase project (PostgreSQL + Storage)
- A Cloudflare account (Pages & Turnstile)
- Optional: Telegram Bot token and Google Places API key (Photon fallback is supported)

### Local Setup

1. Clone the repository:

```bash
git clone https://github.com/hepimanfison/pantau-banjir-palembang.git
cd pantau-banjir-palembang
```

2. Install dependencies:

```bash
npm install
```

3. Configure environment variables in `.env.local` (never commit real secrets):

```bash
SUPABASE_URL=your_supabase_project_url
SUPABASE_SECRET_KEY=your_supabase_server_secret_key
TURNSTILE_SITE_KEY=your_turnstile_site_key
TURNSTILE_SECRET_KEY=your_turnstile_secret_key
TELEGRAM_BOT_TOKEN=your_telegram_bot_token
GOOGLE_PLACES_API_KEY=your_optional_google_places_api_key
IP_HMAC_SECRET=your_random_hmac_secret
```

4. Run the local development server:

```bash
npm run dev
```

## Deployment

JingokBanyu is deployed on **Cloudflare Pages** (connected to the `main` branch). Set the environment variables above in your Cloudflare Pages project settings and apply the latest Supabase SQL migrations (including RLS policies, `rate_limit_events`, `bmkg_alert_cache`, and `admin_audit_logs`) before deploying to production.

## Roadmap

- Externalize city coordinates, hotspot definitions, and tidal station parameters into a single config file so other flood-prone cities can fork and deploy easily.
- Add automated integration and security tests for rate limiting, consensus rules, and archive anonymization.
- Publish step-by-step SQL migration and self-hosting guides in both Indonesian and English.
- Expand open-data documentation for researchers and local disaster-response agencies using `/api/archive`.

## Contributing

Contributions, bug reports, security feedback, and localization improvements are welcome. Please open an issue before submitting major architectural changes, and never include real API keys, tokens, or personal citizen data in issues or pull requests.

## License

Add your preferred open-source license (for example, MIT) in a `LICENSE` file at the root of this repository before distributing.
