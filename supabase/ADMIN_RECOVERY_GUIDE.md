# Panduan Pemulihan Akses Admin JingokBanyu (Tanpa Membuka Policy Publik)

Jangan pernah membuat policy `USING (true)` untuk role `authenticated` ataupun `anon` sebagai rollback. Jika akun pengelola tidak bisa mengubah atau menghapus laporan setelah migrasi V2.35, ikuti langkah berikut di **Supabase Dashboard → SQL Editor**:

## 1. Periksa `raw_app_meta_data` Akun Pengelola
```sql
SELECT id, email, raw_app_meta_data
FROM auth.users
WHERE email = 'EMAIL_ADMIN_ANDA';
```
Pastikan kolom `raw_app_meta_data` memuat `"role": "admin"` (bukan di `raw_user_meta_data`).

## 2. Tetapkan atau Perbaiki Role Admin pada `app_metadata`
```sql
UPDATE auth.users
SET raw_app_meta_data = COALESCE(raw_app_meta_data, '{}'::jsonb) || '{"role": "admin"}'::jsonb
WHERE email = 'EMAIL_ADMIN_ANDA';
```

## 3. Segarkan Sesi JWT (Wajib)
1. Buka JingokBanyu → Panel Pengelola → klik **Keluar** (Logout).
2. Login kembali menggunakan email & password admin Anda agar Supabase menerbitkan access token JWT baru yang memuat klaim `app_metadata.role = "admin"`.
3. Jika perlu memverifikasi klaim dari sisi server, panggil `GET /api/admin-check` dengan header `Authorization: Bearer <access_token>` (harus mengembalikan HTTP `200`).

## 4. Pastikan Pendaftaran Akun Publik Nonaktif
Di Supabase Dashboard → **Authentication → Providers → Email**, pastikan **Allow new users to sign up** dalam posisi **OFF** agar tidak ada pengguna luar yang bisa mendaftar ke role `authenticated`.
