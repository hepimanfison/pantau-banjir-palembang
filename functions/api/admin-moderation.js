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

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  'Content-Type': 'application/json; charset=utf-8'
};

const PUBLIC_REPORT_COLUMNS = [
  'id', 'created_at', 'expires_at', 'location_name', 'latitude', 'longitude',
  'severity', 'water_depth_cm', 'depth_category', 'description', 'photo_url',
  'status', 'is_verified', 'still_flooded_count', 'receded_count', 'in_risk_zone'
].join(',');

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

function publicPhotoUrl(env, fileName) {
  const baseUrl = env.SUPABASE_URL || env.VITE_SUPABASE_URL;
  return `${baseUrl}/storage/v1/object/public/report-photos/${encodeURIComponent(fileName)}`;
}

async function findReportPhoto(env, reportId) {
  const rows = await supabaseServiceRest(
    env,
    `uploaded_photos?used_by_report_id=eq.${encodeURIComponent(reportId)}&select=file_name&limit=1`
  );
  return rows?.[0]?.file_name ? publicPhotoUrl(env, rows[0].file_name) : '';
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
      const [flags, auditLogs, hidden, photos] = await Promise.all([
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
        )
      ]);
      return jsonResponse({
        ok: true,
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

      if (!reportId || !['hide', 'unhide', 'verify', 'unverify', 'recede', 'set_severity', 'delete'].includes(action)) {
        return jsonResponse({ ok: false, error: 'Parameter moderasi tidak valid.' }, 400);
      }

      const severity = String(body?.severity || '').trim();
      if (action === 'set_severity' && !['low', 'medium', 'high'].includes(severity)) {
        return jsonResponse({ ok: false, error: 'Tingkat keparahan tidak valid.' }, 400);
      }

      let updatedReport = null;
      if (action === 'delete') {
        await supabaseServiceRest(
          env,
          `flood_reports?id=eq.${encodeURIComponent(reportId)}`,
          { method: 'DELETE' }
        );
      } else {
        const patchMap = {
          hide: { status: 'hidden' },
          unhide: { status: 'active' },
          // Foto hanya dipublikasikan bersama tinjauan pengelola
          unverify: { is_verified: false, photo_url: '' },
          recede: { status: 'receded' },
          set_severity: { status: 'active', severity }
        };
        if (action === 'verify') {
          const photoUrl = await findReportPhoto(env, reportId);
          patchMap.verify = photoUrl ? { is_verified: true, photo_url: photoUrl } : { is_verified: true };
        }
        const rows = await supabaseServiceRest(
          env,
          `flood_reports?id=eq.${encodeURIComponent(reportId)}&select=${PUBLIC_REPORT_COLUMNS}`,
          {
            method: 'PATCH',
            prefer: 'return=representation',
            body: patchMap[action]
          }
        );
        updatedReport = rows?.[0] || null;
        if (!updatedReport) {
          return jsonResponse({ ok: false, error: 'Laporan tidak ditemukan.' }, 404);
        }
      }

      // Wajib catat tindakan ke admin_audit_logs
      await supabaseServiceRest(env, 'admin_audit_logs', {
        method: 'POST',
        body: {
          actor_id: adminCheck.user.id,
          action: `report_${action}`,
          target_table: 'flood_reports',
          target_id: reportId
        }
      });

      return jsonResponse({
        ok: true,
        action,
        report_id: reportId,
        data: updatedReport
      });
    }

    return jsonResponse({ ok: false, error: 'Method tidak diizinkan' }, 405);
  } catch (err) {
    return jsonResponse({ ok: false, error: err?.message || 'Gagal memproses moderasi.' }, 500);
  }
}
