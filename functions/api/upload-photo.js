/**
 * Cloudflare Pages Function: Gerbang Aman Unggah Foto Laporan Warga (V2.36)
 * Endpoint: POST /api/upload-photo (multipart/form-data: file, device_token, turnstile_token)
 *
 * Perlindungan V2.36:
 * - Turnstile WAJIB (fail-closed 503 di produksi jika TURNSTILE_SECRET_KEY kosong)
 * - Rate limit persisten di database (rate_limit_events) per token (8/jam) & per HMAC IP (24/jam) — tanpa Map memori
 * - Batas ukuran 5 MB, cek magic bytes asli (JPG/PNG/WebP), hapus EXIF/GPS/XMP secara biner
 * - Mencatat file ke public.uploaded_photos & membersihkan foto yatim (> 2 jam tanpa laporan)
 */

import { MAX_PHOTO_BYTES, sanitizeUploadedPhoto } from '../../src/lib/imageSanitize.js';
import {
  hmacSha256Hex,
  verifyTurnstileStrict,
  checkAndRecordDbRateLimit,
  cleanupOrphanPhotos,
  createTicket,
  TICKET_TTL_MS
} from '../../src/lib/serverSecurity.js';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Content-Type': 'application/json; charset=utf-8'
};

function jsonResponse(payload, status = 200) {
  return new Response(JSON.stringify(payload), { status, headers: CORS_HEADERS });
}

async function supabaseAdminRest(env, path, { method = 'GET', body, prefer } = {}) {
  const baseUrl = env.SUPABASE_URL || env.VITE_SUPABASE_URL;
  const serviceKey = env.SUPABASE_SERVICE_ROLE_KEY;
  const headers = {
    apikey: serviceKey,
    'Content-Type': 'application/json'
  };
  if (!serviceKey.startsWith('sb_secret_')) {
    headers.Authorization = `Bearer ${serviceKey}`;
  }
  if (prefer) headers.Prefer = prefer;

  const res = await fetch(`${baseUrl}/rest/v1/${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`Database error (${res.status}): ${text.slice(0, 160)}`);
  return text ? JSON.parse(text) : null;
}

export async function onRequest(context) {
  const { request, env } = context;

  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }
  if (request.method !== 'POST') {
    return jsonResponse({ ok: false, error: 'Method tidak diizinkan' }, 405);
  }

  const baseUrl = env.SUPABASE_URL || env.VITE_SUPABASE_URL;
  const serviceKey = env.SUPABASE_SERVICE_ROLE_KEY;
  if (!baseUrl || !serviceKey) {
    return jsonResponse(
      { ok: false, error: 'Server penyimpanan foto belum dikonfigurasi.' },
      500
    );
  }

  const contentLength = Number(request.headers.get('Content-Length') || 0);
  if (contentLength > MAX_PHOTO_BYTES + 256 * 1024) {
    return jsonResponse({ ok: false, error: 'Ukuran foto melebihi batas 5 MB.' }, 413);
  }

  let formData;
  try {
    formData = await request.formData();
  } catch {
    return jsonResponse({ ok: false, error: 'Format multipart/form-data tidak valid.' }, 400);
  }

  const deviceToken = String(formData.get('device_token') || '').trim();
  if (!deviceToken || deviceToken.length < 8 || deviceToken.length > 128) {
    return jsonResponse({ ok: false, error: 'Token perangkat tidak valid.' }, 400);
  }

  const remoteIp = request.headers.get('CF-Connecting-IP') || '';
  const turnstileToken = String(formData.get('turnstile_token') || '').trim();

  // 1. Turnstile wajib (fail-closed di produksi)
  const tsCheck = await verifyTurnstileStrict(env, turnstileToken, remoteIp);
  if (!tsCheck.ok) {
    return jsonResponse({ ok: false, error: tsCheck.error }, tsCheck.status);
  }

  const file = formData.get('file');
  if (!file || typeof file.arrayBuffer !== 'function') {
    return jsonResponse({ ok: false, error: 'File foto tidak ditemukan.' }, 400);
  }
  if (typeof file.size === 'number' && file.size > MAX_PHOTO_BYTES) {
    return jsonResponse({ ok: false, error: 'Ukuran foto melebihi batas 5 MB.' }, 413);
  }

  const hashSecret = env.REPORT_HASH_SECRET || serviceKey;
  const tokenHash = await hmacSha256Hex(hashSecret, `tok:${deviceToken}`);
  const ipHash = remoteIp ? await hmacSha256Hex(hashSecret, `ip:${remoteIp}`) : null;

  // 2. DB rate limit (per token 8/jam, per IP 24/jam) — tanpa Map di memori
  try {
    const rl = await checkAndRecordDbRateLimit(env, supabaseAdminRest, {
      action: 'upload',
      tokenHash,
      ipHash,
      maxPerToken: 8,
      maxPerIp: 24,
      windowMinutes: 60
    });
    if (!rl.ok) {
      return jsonResponse({ ok: false, error: rl.error }, rl.status);
    }
  } catch (err) {
    return jsonResponse({ ok: false, error: err?.message || 'Gagal memeriksa batas unggahan.' }, 500);
  }

  let sanitized;
  try {
    const rawBytes = new Uint8Array(await file.arrayBuffer());
    sanitized = sanitizeUploadedPhoto(rawBytes);
  } catch (err) {
    const msg = err?.message || 'Berkas gambar tidak valid.';
    const status = msg.includes('5 MB') ? 413 : 400;
    return jsonResponse({ ok: false, error: msg }, status);
  }

  const randomHex = Array.from(crypto.getRandomValues(new Uint8Array(8)))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  const fileName = `flood_${Date.now()}_${randomHex}.${sanitized.ext}`;

  const storageHeaders = {
    apikey: serviceKey,
    'Content-Type': sanitized.mime,
    'x-upsert': 'false'
  };
  if (!serviceKey.startsWith('sb_secret_')) {
    storageHeaders.Authorization = `Bearer ${serviceKey}`;
  }

  try {
    const uploadRes = await fetch(
      `${baseUrl}/storage/v1/object/report-photos/${encodeURIComponent(fileName)}`,
      {
        method: 'POST',
        headers: storageHeaders,
        body: sanitized.bytes
      }
    );
    if (!uploadRes.ok) {
      const errText = await uploadRes.text();
      return jsonResponse(
        { ok: false, error: `Gagal menyimpan foto (${uploadRes.status}): ${errText.slice(0, 120)}` },
        502
      );
    }

    // Token Turnstile sekali pakai sudah habis di sini, jadi /api/reports memakai tiket ini
    const reportTicket = createTicket();

    // Catat foto sah di public.uploaded_photos (hanya hash tiket yang disimpan)
    await supabaseAdminRest(env, 'uploaded_photos', {
      method: 'POST',
      body: {
        file_name: fileName,
        actor_hash: tokenHash,
        ip_hash: ipHash,
        mime: sanitized.mime,
        size_bytes: sanitized.bytes.length,
        used_by_report_id: null,
        ticket_hash: await hmacSha256Hex(hashSecret, `ticket:${reportTicket}`),
        ticket_expires_at: new Date(Date.now() + TICKET_TTL_MS).toISOString()
      }
    });

    // Bersihkan foto yatim (> 2 jam tanpa laporan)
    await cleanupOrphanPhotos(env, supabaseAdminRest).catch(() => {});

    return jsonResponse({
      ok: true,
      fileName,
      reportTicket,
      mime: sanitized.mime,
      size: sanitized.bytes.length,
      exifStripped: true
    });
  } catch (err) {
    return jsonResponse({ ok: false, error: err?.message || 'Gagal mengunggah foto.' }, 502);
  }
}
