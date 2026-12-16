/**
 * Cloudflare Pages Function: Verifikasi Sesi Pengelola (Admin) di Server
 * Endpoint: GET /api/admin-check
 * Header: Authorization: Bearer <supabase_access_token>
 *
 * - Tanpa token / token tidak valid -> 401 Unauthorized
 * - User login biasa (bukan app_metadata.role = 'admin') -> 403 Forbidden
 * - Admin valid -> 200 OK
 */

import { verifyAdminJwt } from '../../src/lib/adminAuth.js';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  'Content-Type': 'application/json; charset=utf-8'
};

export async function onRequest(context) {
  const { request, env } = context;

  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }
  if (request.method !== 'GET') {
    return new Response(JSON.stringify({ ok: false, error: 'Method tidak diizinkan' }), {
      status: 405,
      headers: CORS_HEADERS
    });
  }

  const check = await verifyAdminJwt(request, env);
  if (!check.ok) {
    return new Response(JSON.stringify({ ok: false, error: check.error }), {
      status: check.status,
      headers: CORS_HEADERS
    });
  }

  return new Response(
    JSON.stringify({
      ok: true,
      admin: true,
      user: check.user
    }),
    { status: 200, headers: CORS_HEADERS }
  );
}
