/**
 * Cloudflare Pages Function: Moderasi Pengelola (report_flags, status 'hidden', & admin_audit_logs)
 * Endpoint:
 * - GET  /api/admin-moderation -> Daftar report_flags & admin_audit_logs terbaru
 * - POST /api/admin-moderation -> Aksi moderasi ('hide' | 'unhide' | 'verify' | 'unverify' | 'recede' | 'set_severity' | 'delete')
 *                                 yang memperbarui flood_reports dan mencatat ke admin_audit_logs.
 *
 * Otorisasi: WAJIB JWT Supabase + app_metadata.role === 'admin' (401 tanpa token, 403 bukan admin).
 */

import { verifyAdminJwt } from '../../src/lib/adminAuth.js';
import { AKSI_MODERASI, buatTautanHubung, moderasiLaporan, publicPhotoUrl } from '../../src/lib/moderasi.js';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  'Content-Type': 'application/json; charset=utf-8'
};

function jsonResponse(payload, status = 200) {
  return new Response(JSON.stringify(payload), { status, headers: CORS_HEADERS });
}

async function supabaseServiceRest(env, path, { method = 'GET', body, prefer } = {}) {
  const baseUrl = env.SUPABASE_URL || env.VITE_SUPABASE_URL;
  const serviceKey = env.SUPABASE_SERVICE_ROLE_KEY;
  if (!baseUrl || !serviceKey) {
    throw new Error('Server belum dikonfigurasi (SUPABASE_SERVICE_ROLE_KEY tidak ditemukan)');
  }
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

  const adminCheck = await verifyAdminJwt(request, env);
  if (!adminCheck.ok) {
    return jsonResponse({ ok: false, error: adminCheck.error }, adminCheck.status);
  }

  try {
    if (request.method === 'GET') {
      const [flags, auditLogs, hidden, photos, telegram] = await Promise.all([
        supabaseServiceRest(
          env,
          'report_flags?select=id,report_id,reason,created_at,flood_reports(location_name,status)&order=created_at.desc&limit=100'
        ),
        supabaseServiceRest(
          env,
          'admin_audit_logs?select=id,actor_id,action,target_table,target_id,created_at&order=created_at.desc&limit=50'
        ),
        supabaseServiceRest(
          env,
          'flood_reports?status=eq.hidden&select=id,location_name,created_at&order=created_at.desc&limit=50'
        ),
        supabaseServiceRest(
          env,
          'uploaded_photos?used_by_report_id=not.is.null&select=file_name,used_by_report_id&order=created_at.desc&limit=200'
        ),
        supabaseServiceRest(
          env,
          `admin_telegram_links?user_id=eq.${adminCheck.user.id}&select=chat_id,first_name`
        )
      ]);
      return jsonResponse({
        ok: true,
        telegram: { terhubung: Boolean(telegram?.[0]?.chat_id), nama: telegram?.[0]?.chat_id ? telegram[0].first_name : null },
        flags: flags || [],
        auditLogs: auditLogs || [],
        hidden: hidden || [],
        photos: (photos || []).map((p) => ({
          report_id: p.used_by_report_id,
          url: publicPhotoUrl(env, p.file_name)
        }))
      });
    }

    if (request.method === 'POST') {
      const body = await request.json().catch(() => null);
      const reportId = String(body?.report_id || '').trim();
      const action = String(body?.action || '').trim();

      if (action === 'telegram_link') {
        return jsonResponse({ ok: true, url: await buatTautanHubung(env, supabaseServiceRest, adminCheck.user.id) });
      }
      if (action === 'telegram_unlink') {
        await supabaseServiceRest(env, `admin_telegram_links?user_id=eq.${adminCheck.user.id}`, { method: 'DELETE' });
        return jsonResponse({ ok: true });
      }

      if (!reportId || !AKSI_MODERASI.includes(action)) {
        return jsonResponse({ ok: false, error: 'Parameter moderasi tidak valid.' }, 400);
      }

      const severity = String(body?.severity || '').trim();
      if (action === 'set_severity' && !['low', 'medium', 'high'].includes(severity)) {
        return jsonResponse({ ok: false, error: 'Tingkat keparahan tidak valid.' }, 400);
      }

      const updatedReport = await moderasiLaporan(env, supabaseServiceRest, {
        reportId, action, severity, actorId: adminCheck.user.id
      });
      if (!updatedReport) {
        return jsonResponse({ ok: false, error: 'Laporan tidak ditemukan.' }, 404);
      }

      return jsonResponse({
        ok: true,
        action,
        report_id: reportId,
        data: action === 'delete' ? null : updatedReport
      });
    }

    return jsonResponse({ ok: false, error: 'Method tidak diizinkan' }, 405);
  } catch (err) {
    return jsonResponse({ ok: false, error: err?.message || 'Gagal memproses moderasi.' }, 500);
  }
}
