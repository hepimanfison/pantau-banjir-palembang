# Panduan Deploy & Keamanan JingokBanyu (Pantau Banjir Palembang)

## 1. Setup Database Supabase (Instalasi Baru vs Upgrade)
- **Instalasi Baru**: Jalankan `supabase/schema.sql` di **Supabase Dashboard → SQL Editor**. Skrip ini langsung menerapkan RLS ketat, `REVOKE` pada seluruh tabel privat, `ALTER DEFAULT PRIVILEGES FOR ROLE postgres`, status `hidden`, dan bucket `report-photos` tanpa policy upload/list publik.
- **Upgrade dari Versi Lama**: ikuti urutan ini, jangan dibalik.
  1. Backup database, lalu jalankan `supabase/audit_live_satu_hasil.sql` (hanya membaca).
  2. Beri role admin pada akun pengelola (langkah 2 di bawah), lalu logout dan login ulang.
  3. Jalankan `supabase/v2_37_langkah_1_aplikasi.sql`. Isinya aman untuk situs lama yang masih berjalan.
  4. Isi semua variabel di langkah 3, termasuk kunci Turnstile.
  5. Deploy kode V2.37. Tes kirim laporan tanpa foto dan dengan foto.
  6. Jalankan `supabase/v2_37_langkah_2_akses.sql`. Cek login pengelola, peta, dan Arsip.
  7. Jalankan `supabase/v2_37_langkah_3_storage.sql`. Tes kirim foto sekali lagi.

## 2. Pengaturan Akun Admin (Wajib `app_metadata`, bukan `user_metadata`)
1. Di **Supabase → Authentication → Providers → Email**, matikan **Allow new users to sign up**.
2. Buat akun admin di **Authentication → Users**, lalu tetapkan role admin melalui SQL Editor:
   ```sql
   UPDATE auth.users
   SET raw_app_meta_data = COALESCE(raw_app_meta_data, '{}'::jsonb) || '{"role": "admin"}'::jsonb
   WHERE email = 'EMAIL_ADMIN_ANDA';
   ```
3. Logout dan login ulang di Dashboard Pengelola agar JWT baru memuat `app_metadata.role = "admin"`. Lihat `supabase/ADMIN_RECOVERY_GUIDE.md` jika perlu pemulihan akses.

## 3. Environment Variables & Secrets di Cloudflare Pages
| Nama Variabel | Wajib | Keterangan |
| :--- | :--- | :--- |
| `VITE_SUPABASE_URL` | Ya | URL proyek Supabase (publik) |
| `VITE_SUPABASE_ANON_KEY` | Ya | Kunci `sb_publishable_...` (publik; JANGAN pakai `service_role`) |
| `VITE_TURNSTILE_SITE_KEY` | Ya (Prod) | Site Key Cloudflare Turnstile. **Build gagal jika kosong** |
| `SUPABASE_SERVICE_ROLE_KEY` | Ya | Secret server (`sb_secret_...`) hanya untuk Cloudflare Pages Functions |
| `TURNSTILE_SECRET_KEY` | Ya (Prod) | Secret Cloudflare Turnstile — produksi **wajib gagal (503)** jika kosong |
| `REPORT_HASH_SECRET` | Ya | Kunci rahasia HMAC-SHA256 untuk hash perangkat & hash IP (retensi maks 7 hari) |
| `CRON_SECRET` | Ya | Bearer token untuk cron `/api/bmkg` (POST) dan `/api/telegram-dispatch` |
| `TELEGRAM_BOT_TOKEN` | Opsional | Token bot Telegram dari `@BotFather` |
| `TELEGRAM_WEBHOOK_SECRET` | Ya jika Bot aktif | Header `X-Telegram-Bot-Api-Secret-Token` — webhook menolak semua request jika kosong |
| `GEMINI_API_KEY` | Opsional | Ringkasan obrolan bot. Tanpa ini bot memakai template tetap |
| `GOOGLE_MAPS_API_KEY` | Opsional | Untuk pencarian alamat `/api/places` (FieldMask Essentials + rate limit 60 req/menit) |

## 4. Ringkasan Privasi & Moderasi
- **Hash IP & Perangkat**: Dihash satu arah dengan HMAC-SHA256 untuk rate limit di database (`rate_limit_events`) serta validasi surut (minimal 2 token & 2 IP berbeda) dan otomatis dibersihkan setelah **7 hari** oleh Worker penjadwal (`worker-jadwal/`, tiap 15 menit). Jika Worker itu mati, pembersihan dan sinkronisasi BMKG ikut berhenti.
- **Foto Laporan**: Diunggah lewat `/api/upload-photo` (cek magic bytes, batas 5 MB, hapus EXIF/GPS biner), tautannya baru dipublikasikan setelah ditinjau pengelola.
- **Notifikasi Bahaya Telegram**: Menggunakan template tetap tanpa AI (minimal 3 pelapor berbeda dari 2 sumber). Obrolan bot memakai Gemini: teks pertanyaan ikut dikirim, nama dan lokasi tidak.

## Notifikasi BMKG Sekali per Pelanggan (V2.38)

Jalankan `supabase/v2_38_bmkg_sekali.sql` **sebelum** deploy kode V2.38. Tiap nomor peringatan BMKG dikirim sekali per akun Telegram, dan dikirim lagi hanya jika BMKG menerbitkan nomor baru atau mengubah masa berlakunya.

## Default Notifikasi: Potensi Banjir (V2.40)

Jalankan `supabase/v2_40_potensi_default.sql` **sebelum** deploy kode V2.40.

- **Default**: potensi genangan di titik rawan dalam radius warga, dan laporan warga. **Pilihan**: BMKG, lewat `/bmkg`.
- **Aturan potensi** (`src/lib/potensiBanjir.js`): prakiraan GFS >= 7 mm dalam 3 jam, dalam 6 jam ke depan, jeda 12 jam.
- **Uji balik** Des 2025 - Des 2026 terhadap 8 hari banjir dari berita: 5 tertangkap, sekitar 40 hari peringatan setahun. Aturan dipilih dari data yang sama, jadi kinerja sebenarnya bisa lebih rendah. Tinjau ulang setelah satu musim hujan.

## Titik Rawan dari Berita (V2.46)

Jalankan `supabase/v2_46_titik_dari_berita.sql` **sebelum** deploy kode V2.46. Tidak ada secret baru: memakai `CRON_SECRET`, `GEMINI_API_KEY`, dan bot yang sudah ada.

- Worker penjadwal memanggil `POST /api/berita-banjir` tiap 15 menit. RSS Antara Sumsel, detikSumbagsel, Sripoku, dan Tribun Sumsel disaring dengan kata banjir/genangan, lalu paling banyak 2 berita per jalan dibaca Gemini untuk diambil nama jalannya.
- Titik yang sudah ada: tanggal dan sumber kejadian terbarunya diperbarui otomatis (tabel `titik_rawan_dinamis`, jenis `kabar`).
- Titik baru: dikirim ke Telegram pengelola dengan tombol *Tambahkan ke peta*, *Ubah lokasi*, dan *Abaikan*. Yang diabaikan tidak diusulkan lagi selama 60 hari.
- Lokasi yang dilaporkan warga pada 3 hari berbeda dalam 30 hari dan jauh dari titik mana pun juga diusulkan.
- 26 titik awal tetap ada di `src/lib/titikRawan.js`. Kalau database atau RSS bermasalah, peta tetap memakai daftar itu.
- Hasil tiap jalan terlihat di log Worker `jingokbanyu-jadwal`, baris `Berita:`.

## Tinjauan lewat Telegram & Label Dukungan (V2.45)

Jalankan `supabase/v2_45_telegram_pengelola.sql` **sebelum** deploy kode V2.45.

- **Hubungkan**: panel pengelola > Tinjau lewat Telegram > Hubungkan Telegram. Tautannya sekali pakai dan berlaku 10 menit. Memutus hubungan juga dari panel. Jika akun pengelola dihapus atau perannya dicabut, hapus juga barisnya di `admin_telegram_links`.
- **Yang dikirim**: laporan berfoto dan aduan pertama atas sebuah laporan. Tiap ketukan dicek ulang dan dicatat di `admin_audit_logs` dengan akhiran `_telegram`.
- **Kolom `pendukung`**: jumlah warga lain dengan perangkat DAN jaringan berbeda (laporan dalam 200 m & 60 menit, atau konfirmasi masih banjir). Dihitung server, tanpa tinjauan manual.

## Titik Rawan & Status Peta (V2.41)

- Daftar titik ada di `src/lib/titikRawan.js`. Dipakai bersama oleh peta, cek rute, dan bot. Tiap titik wajib punya sumber (daftar Pemkot atau berita) dan koordinat dari OpenStreetMap, bukan perkiraan.
- Status peta memakai aturan yang sama dengan bot (`src/lib/potensiBanjir.js`). Ambang per titik hanya untuk Mode Simulasi.
- Setelah banjir besar: tambah titik baru beserta sumbernya, perbarui `TANGGAL_TINJAU_TITIK`, lalu jalankan `npm test`.

## Penjadwal 15 Menit (Cloudflare Worker)

Folder `worker-jadwal/` berisi Worker terpisah bernama `jingokbanyu-jadwal`. Tiap 15 menit (menit 7, 22, 37, 52) Worker ini:

1. mengambil peringatan dini BMKG dan mengirimkannya ke `/api/bmkg`;
2. memanggil `/api/telegram-dispatch` untuk notifikasi dan pembersihan data 7 hari.

- **Secret**: `CRON_SECRET` di Worker ini harus sama dengan `CRON_SECRET` di proyek Pages. Jika salah satu diganti, ganti keduanya lalu deploy ulang Pages.
- **Cek kesehatan**: Workers & Pages > `jingokbanyu-jadwal` > Settings > Trigger Events > View events. Jalan yang gagal tercatat merah, rinciannya di tab Logs.
- **GitHub Actions** (`telegram-dispatch.yml`) hanya cadangan manual: tab Actions > Run workflow. Perlu secret `CRON_SECRET` yang sama di GitHub.
