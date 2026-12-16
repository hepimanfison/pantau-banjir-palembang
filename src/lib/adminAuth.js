/**
 * Verifikasi JWT Supabase & klaim app_metadata.role === 'admin' di sisi server.
 *
 * Aturan keamanan:
 * - Tanpa header Authorization: Bearer <jwt> -> 401 Unauthorized.
 * - Token tidak valid / kedaluwarsa saat diverifikasi ke Supabase Auth (/auth/v1/user) -> 401 Unauthorized.
 * - User login valid tetapi app_metadata.role !== 'admin' (termasuk jika user_metadata.role === 'admin') -> 403 Forbidden.
 * - Hanya user terverifikasi dengan app_metadata.role === 'admin' -> 200 OK.
 */

export async function verifyAdminJwt(request, env, fetchImpl = fetch) {
  const authHeader = request.headers.get('Authorization') || '';
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  const token = match ? match[1].trim() : '';

  if (!token) {
    return { ok: false, status: 401, error: 'Token otorisasi tidak ditemukan.' };
  }

  const baseUrl = env?.SUPABASE_URL || env?.VITE_SUPABASE_URL;
  const apiKey = env?.SUPABASE_SERVICE_ROLE_KEY || env?.VITE_SUPABASE_ANON_KEY;
  if (!baseUrl || !apiKey) {
    return { ok: false, status: 500, error: 'Konfigurasi autentikasi server belum lengkap.' };
  }

  let res;
  try {
    res = await fetchImpl(`${baseUrl}/auth/v1/user`, {
      method: 'GET',
      headers: {
        apikey: apiKey,
        Authorization: `Bearer ${token}`
      }
    });
  } catch {
    return { ok: false, status: 502, error: 'Gagal menghubungi layanan autentikasi Supabase.' };
  }

  if (!res.ok) {
    return { ok: false, status: 401, error: 'Token sesi tidak valid atau sudah kedaluwarsa.' };
  }

  const user = await res.json().catch(() => null);
  if (!user || !user.id) {
    return { ok: false, status: 401, error: 'Identitas pengguna tidak valid.' };
  }

  // WAJIB baca app_metadata, JANGAN pernah percaya user_metadata
  const appRole = user.app_metadata?.role;
  if (appRole !== 'admin') {
    return {
      ok: false,
      status: 403,
      error: 'Akses ditolak: akun ini tidak memiliki peran admin (app_metadata.role).'
    };
  }

  return {
    ok: true,
    status: 200,
    user: {
      id: user.id,
      email: user.email || null,
      role: 'admin'
    }
  };
}
