# Pantau Banjir & Risiko Wilayah — Kota Palembang (Cloudflare Pages + Supabase)

Proyek siap produksi menggunakan **Vite + React 18 + Tailwind CSS + Leaflet.js + Recharts + Supabase Client + Cloudflare Pages Functions**.

## Fitur Produksi Utama
- **Otomatis Bebas Data Dummy:** Begitu `VITE_SUPABASE_URL` dan `VITE_SUPABASE_ANON_KEY` diisi, mode simulasi lokal otomatis dimatikan dan seluruh peta mengambil data real-time dari Supabase (`flood_reports` + `risk_layers`).
- **Cloudflare Pages Function (`/api/bmkg`):** Proxy + Edge Cache otomatis untuk **Peringatan Dini Cuaca BMKG (CAP XML Sumsel/Palembang)** dan prakiraan cuaca kelurahan agar aman dari CORS & rate limit BMKG.
- **Kompresi Foto Otomatis:** Foto unggahan warga otomatis dikompres di browser (maks 800px JPEG) sebelum dikirim ke Supabase Storage (`report-photos`).

## Langkah Deploy (10 Menit)

### 1. Setup Supabase
1. Buat proyek gratis di [supabase.com](https://supabase.com).
2. Buka **SQL Editor**, salin dan jalankan seluruh isi file `supabase/schema.sql`.
3. Buka **Authentication → Users → Add User** untuk membuat email & password admin/petugas.
4. Salin **Project URL** dan **anon public key** dari **Settings → API**.

### 2. Push ke GitHub & Deploy ke Cloudflare Pages
1. Ekstrak arsip ini lalu unggah ke repository GitHub Anda.
2. Buka [Cloudflare Dashboard](https://dash.cloudflare.com) → **Workers & Pages → Create → Pages → Connect to Git**.
3. Pilih repository Anda dan gunakan pengaturan build berikut:
   - **Framework preset:** `Vite`
   - **Build command:** `npm run build`
   - **Build output directory:** `dist`
4. Di bagian **Environment variables (Production & Preview)**, tambahkan:
   - `VITE_SUPABASE_URL` = Project URL Supabase Anda
   - `VITE_SUPABASE_ANON_KEY` = Anon Key Supabase Anda
5. Klik **Save and Deploy**. Folder `functions/api/bmkg.js` akan otomatis aktif sebagai endpoint `/api/bmkg`.

### Alternatif Deploy Cepat via Terminal (Wrangler)
```bash
npm install
npm run build
npx wrangler pages deploy dist --project-name pantau-banjir-palembang
```
