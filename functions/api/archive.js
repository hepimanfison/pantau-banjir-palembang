/**
 * Cloudflare Pages Function: Arsip Kejadian & Data Terbuka Anonim (V2.36)
 * Endpoint: GET /api/archive?days=90&limit=500
 *
 * Keamanan & Privasi:
 * - HANYA mengembalikan kolom anonim (TANPA id, TANPA photo_url, TANPA description, TANPA reporter_hash).
 * - Koordinat dibulatkan ke 4 desimal (~11 m).
 * - Laporan tersembunyi ('hidden') TIDAK pernah ikut.
 * - Dibatasi maksimal 1000 baris per permintaan.
 */

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Content-Type': 'application/json; charset=utf-8'
};

export const ARCHIVE_ANONYMOUS_COLUMNS = [
  'created_at',
  'expires_at',
  'location_name',
  'latitude',
  'longitude',
  'severity',
  'water_depth_cm',
  'depth_category',
  'status',
  'is_verified',
  'still_flooded_count',
  'receded_count',
  'in_risk_zone'
];

const ALLOWED_PUBLIC_STATUSES = new Set(['active', 'receded']);
const MAX_ARCHIVE_ROWS = 1000;
const DEFAULT_ARCHIVE_ROWS = 500;

export function sanitizeArchiveRows(rawRows = []) {
  return (Array.isArray(rawRows) ? rawRows : [])
    .filter((r) => r && ALLOWED_PUBLIC_STATUSES.has(r.status))
    .map((r) => ({
      created_at: r.created_at,
      expires_at: r.expires_at ?? null,
      location_name: r.location_name || '',
      latitude: Number.isFinite(Number(r.latitude)) ? Number(Number(r.latitude).toFixed(4)) : null,
      longitude: Number.isFinite(Number(r.longitude)) ? Number(Number(r.longitude).toFixed(4)) : null,
      severity: r.severity || '',
      water_depth_cm: r.water_depth_cm ?? null,
      depth_category: r.depth_category || '',
      status: r.status,
      is_verified: Boolean(r.is_verified),
      still_flooded_count: Number(r.still_flooded_count) || 0,
      receded_count: Number(r.receded_count) || 0,
      in_risk_zone: Boolean(r.in_risk_zone)
    }));
}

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

  const baseUrl = env?.SUPABASE_URL || env?.VITE_SUPABASE_URL;
  const serviceKey = env?.SUPABASE_SERVICE_ROLE_KEY;
  if (!baseUrl || !serviceKey) {
    return new Response(
      JSON.stringify({ ok: false, error: 'Server arsip belum dikonfigurasi.' }),
      { status: 500, headers: CORS_HEADERS }
    );
  }

  const url = new URL(request.url);
  const rawDays = Number(url.searchParams.get('days') ?? 90);
  const days = Number.isFinite(rawDays) && rawDays >= 0 ? Math.min(Math.floor(rawDays), 3650) : 90;

  const rawLimit = Number(url.searchParams.get('limit') ?? DEFAULT_ARCHIVE_ROWS);
  const limit = Number.isFinite(rawLimit)
    ? Math.max(1, Math.min(Math.floor(rawLimit), MAX_ARCHIVE_ROWS))
    : DEFAULT_ARCHIVE_ROWS;

  const params = new URLSearchParams();
  params.set('select', ARCHIVE_ANONYMOUS_COLUMNS.join(','));
  params.set('status', 'in.(active,receded)');
  params.set('order', 'created_at.desc');
  params.set('limit', String(limit));

  if (days > 0) {
    const cutoffIso = new Date(Date.now() - days * 24 * 3600 * 1000).toISOString();
    params.set('created_at', `gte.${cutoffIso}`);
  }

  const headers = {
    apikey: serviceKey,
    'Content-Type': 'application/json'
  };
  if (!serviceKey.startsWith('sb_secret_')) {
    headers.Authorization = `Bearer ${serviceKey}`;
  }

  try {
    const res = await fetch(`${baseUrl}/rest/v1/flood_reports?${params.toString()}`, {
      method: 'GET',
      headers
    });
    if (!res.ok) {
      const txt = await res.text();
      return new Response(
        JSON.stringify({ ok: false, error: `Gagal memuat arsip (${res.status}): ${txt.slice(0, 120)}` }),
        { status: 502, headers: CORS_HEADERS }
      );
    }

    const rawRows = await res.json();
    const rows = sanitizeArchiveRows(rawRows);
    return new Response(
      JSON.stringify({
        ok: true,
        days,
        limit,
        count: rows.length,
        rows
      }),
      {
        status: 200,
        headers: {
          ...CORS_HEADERS,
          'Cache-Control': 'public, max-age=120'
        }
      }
    );
  } catch (err) {
    return new Response(
      JSON.stringify({ ok: false, error: err?.message || 'Gagal memuat data arsip.' }),
      { status: 502, headers: CORS_HEADERS }
    );
  }
}
