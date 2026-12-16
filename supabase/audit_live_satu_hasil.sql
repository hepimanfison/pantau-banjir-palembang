-- AUDIT KEAMANAN JINGOKBANYU (HANYA BACA)
-- Menggantikan audit_readonly_inspect.sql. Seluruh hasil keluar dalam SATU sel JSON.
-- Tidak menampilkan email, chat_id, isi laporan, atau key.
-- Cara pakai: jalankan di Supabase > SQL Editor, lalu salin isi kolom hasil_audit.

SELECT jsonb_pretty(jsonb_build_object(
  'tabel_dan_rls', (
    SELECT jsonb_agg(jsonb_build_object(
      'nama', c.relname, 'jenis', c.relkind, 'rls', c.relrowsecurity) ORDER BY c.relname)
    FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p', 'v', 'm', 'f')
  ),
  'policy', (
    SELECT jsonb_agg(jsonb_build_object(
      'tabel', schemaname || '.' || tablename, 'nama', policyname, 'mode', permissive,
      'role', roles::text, 'aksi', cmd, 'using', qual, 'check', with_check)
      ORDER BY schemaname, tablename, policyname)
    FROM pg_policies WHERE schemaname IN ('public', 'storage')
  ),
  'grant_tabel', (
    SELECT jsonb_agg(x) FROM (
      SELECT table_name AS tabel, grantee AS role,
             string_agg(privilege_type, ', ' ORDER BY privilege_type) AS izin
      FROM information_schema.role_table_grants
      WHERE table_schema = 'public' AND grantee IN ('PUBLIC', 'anon', 'authenticated')
      GROUP BY table_name, grantee ORDER BY table_name, grantee
    ) x
  ),
  'grant_kolom', (
    SELECT jsonb_agg(x) FROM (
      SELECT table_name AS tabel, grantee AS role, privilege_type AS izin,
             string_agg(column_name, ', ' ORDER BY column_name) AS kolom
      FROM information_schema.column_privileges
      WHERE table_schema = 'public' AND grantee IN ('PUBLIC', 'anon', 'authenticated')
      GROUP BY table_name, grantee, privilege_type ORDER BY table_name, grantee, privilege_type
    ) x
  ),
  'fungsi_public', (
    SELECT jsonb_agg(jsonb_build_object(
      'nama', p.proname, 'argumen', pg_get_function_identity_arguments(p.oid),
      'security_definer', p.prosecdef,
      'public', has_function_privilege('public', p.oid, 'EXECUTE'),
      'anon', has_function_privilege('anon', p.oid, 'EXECUTE'),
      'authenticated', has_function_privilege('authenticated', p.oid, 'EXECUTE')) ORDER BY p.proname)
    FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND NOT EXISTS (SELECT 1 FROM pg_depend d WHERE d.objid = p.oid AND d.deptype = 'e')
  ),
  'trigger', (
    SELECT jsonb_agg(jsonb_build_object('tabel', c.relname, 'nama', t.tgname))
    FROM pg_trigger t JOIN pg_class c ON c.oid = t.tgrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND NOT t.tgisinternal
  ),
  'bucket', (
    SELECT jsonb_agg(jsonb_build_object(
      'id', id, 'public', public, 'batas_ukuran', file_size_limit, 'mime', allowed_mime_types))
    FROM storage.buckets
  ),
  'jumlah_laporan', (
    SELECT jsonb_build_object(
      'total', count(*),
      'expires_at_kosong', count(*) FILTER (WHERE expires_at IS NULL),
      'masih_berlaku', count(*) FILTER (WHERE expires_at > now()))
    FROM public.flood_reports
  ),
  'jumlah_akun', (
    SELECT jsonb_build_object(
      'total', count(*),
      'admin', count(*) FILTER (WHERE raw_app_meta_data ->> 'role' = 'admin'),
      'anonim', count(*) FILTER (WHERE is_anonymous))
    FROM auth.users
  )
)) AS hasil_audit;
