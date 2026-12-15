import { createClient } from '@supabase/supabase-js';

const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL || '').trim();
const supabaseAnonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY || '').trim();

export const isSupabaseConfigured = Boolean(
  supabaseUrl &&
    supabaseAnonKey &&
    supabaseUrl.startsWith('https://') &&
    !supabaseUrl.includes('YOUR_PROJECT_REF')
);

export const supabase = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true
      }
    })
  : null;

export const SUPABASE_SQL_SCHEMA = `-- 1. Tabel Utama Laporan Banjir
CREATE TABLE public.flood_reports (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL,
  location_name TEXT NOT NULL,
  latitude DOUBLE PRECISION NOT NULL,
  longitude DOUBLE PRECISION NOT NULL,
  severity TEXT CHECK (severity IN ('low', 'medium', 'high')) NOT NULL,
  water_depth_cm INTEGER NOT NULL,
  description TEXT,
  photo_url TEXT,
  status TEXT DEFAULT 'active' CHECK (status IN ('active', 'receded')) NOT NULL,
  is_verified BOOLEAN DEFAULT false NOT NULL,
  still_flooded_count INTEGER DEFAULT 0 NOT NULL,
  receded_count INTEGER DEFAULT 0 NOT NULL,
  in_risk_zone BOOLEAN DEFAULT false NOT NULL
);

-- 2. Tabel Layer Zona Risiko GeoJSON
CREATE TABLE public.risk_layers (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL,
  layer_name TEXT NOT NULL,
  risk_level TEXT CHECK (risk_level IN ('low', 'medium', 'high')) NOT NULL,
  geojson_data JSONB NOT NULL,
  is_active BOOLEAN DEFAULT true NOT NULL
);

-- 3. Aktifkan Realtime pada tabel flood_reports
ALTER PUBLICATION supabase_realtime ADD TABLE public.flood_reports;

-- 4. Aktifkan Row Level Security (RLS)
ALTER TABLE public.flood_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.risk_layers ENABLE ROW LEVEL SECURITY;

-- Kebijakan Publik: Semua orang bisa melihat dan mengirim laporan baru
CREATE POLICY "Publik dapat membaca laporan" ON public.flood_reports FOR SELECT USING (true);
CREATE POLICY "Publik dapat membuat laporan" ON public.flood_reports FOR INSERT WITH CHECK (true);

-- Kebijakan Update Publik (Hanya untuk voting validasi warga)
CREATE POLICY "Publik dapat memperbarui counter validasi" ON public.flood_reports FOR UPDATE USING (true) WITH CHECK (true);

-- Kebijakan Admin (Authenticated Users): Akses penuh hapus & moderasi
CREATE POLICY "Admin dapat menghapus laporan" ON public.flood_reports FOR DELETE TO authenticated USING (true);
CREATE POLICY "Publik dapat membaca layer risiko" ON public.risk_layers FOR SELECT USING (true);
CREATE POLICY "Admin kelola layer risiko" ON public.risk_layers FOR ALL TO authenticated USING (true) WITH CHECK (true);

-- 5. Storage Bucket untuk Foto Laporan
INSERT INTO storage.buckets (id, name, public) VALUES ('report-photos', 'report-photos', true);
CREATE POLICY "Publik upload foto" ON storage.objects FOR INSERT WITH CHECK (bucket_id = 'report-photos');
CREATE POLICY "Publik lihat foto" ON storage.objects FOR SELECT USING (bucket_id = 'report-photos');`;
