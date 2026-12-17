/**
 * Cloudflare Pages Function: Gerbang Aman Laporan, Suara & Moderasi Warga (V2.37)
 * Endpoint: POST /api/reports
 *
 * Perlindungan:
 * - Turnstile WAJIB pada create, vote, dan flag (gagal 503 di produksi jika TURNSTILE_SECRET_KEY kosong)
 * - Rate limit persisten di database (rate_limit_events) per token & per HMAC IP (batas IP lebih longgar untuk CGNAT)
 * - Vote menolak laporan kedaluwarsa atau status != 'active' (HTTP 409) & total umur laporan maksimal 12 jam
 * - Status 'receded' membutuhkan minimal 2 token berbeda DAN 2 IP berbeda
 * - Foto hanya diterima melalui photo_file_name sah dari /api/upload-photo yang terverifikasi ada & belum dipakai
 */

import { PUBLIC_REPORT_COLUMNS, kabarkanAduan, mintaTinjauanFoto, perbaruiPendukung } from '../../src/lib/moderasi.js';
import { titikRawanTerdekat } from '../../src/lib/potensiBanjir.js';
import { muatTitikRawan } from '../../src/lib/titikRawan.js';
import {
  hmacSha256Hex,
  verifyTurnstileStrict,
  checkAndRecordDbRateLimit
} from '../../src/lib/serverSecurity.js';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Content-Type': 'application/json; charset=utf-8'
};

const DEPTH_MAP = {
  mata_kaki: { depthCm: 10, severity: 'low' },
  betis: { depthCm: 30, severity: 'medium' },
  lutut: { depthCm: 50, severity: 'medium' },
  paha_lebih: { depthCm: 75, severity: 'high' },
  tidak_tahu: { depthCm: 0, severity: 'medium' }
};

const MAX_REPORT_LIFETIME_MS = 12 * 60 * 60 * 1000; // Maksimal 12 jam sejak created_at
const SAFE_PHOTO_FILENAME_RE = /^flood_\d+_[a-f0-9]{16}\.(jpg|png|webp)$/;

function jsonResponse(payload, status = 200) {
  return new Response(JSON.stringify(payload), { status, headers: CORS_HEADERS });
}

async function supabaseAdminRest(env, path, { method = 'GET', body, prefer } = {}) {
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
  if (!res.ok) {
    throw new Error(`Database error (${res.status}): ${text.slice(0, 200)}`);
  }
  return text ? JSON.parse(text) : null;
}

/** Pekerjaan sampingan: tidak menahan dan tidak menggagalkan jawaban ke warga. */
async function diLatar(context, kerja) {
  const aman = kerja().catch((err) => console.error('Pekerjaan latar gagal:', err?.message));
  if (typeof context.waitUntil === 'function') context.waitUntil(aman);
  else await aman;
}

async function segarkanPendukung(env, laporan) {
  if (laporan.status !== 'active') return laporan;
  try {
    return { ...laporan, pendukung: await perbaruiPendukung(env, supabaseAdminRest, laporan.id) };
  } catch (err) {
    console.error('Hitung pendukung gagal:', err?.message);
    return laporan;
  }
}

export async function onRequest(context) {
  const { request, env } = context;

  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }
  if (request.method !== 'POST') {
    return jsonResponse({ ok: false, error: 'Method tidak diizinkan' }, 405);
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return jsonResponse({ ok: false, error: 'Format JSON tidak valid' }, 400);
  }

  const action = body?.action;
  if (!['create', 'vote', 'flag'].includes(action)) {
    return jsonResponse({ ok: false, error: 'Aksi tidak dikenali.' }, 400);
  }

  const rawDeviceToken = String(body?.device_token || '').trim();
  if (!rawDeviceToken || rawDeviceToken.length < 8 || rawDeviceToken.length > 128) {
    return jsonResponse({ ok: false, error: 'Token perangkat tidak valid' }, 400);
  }

  const remoteIp = request.headers.get('CF-Connecting-IP') || '';

  // 1. Turnstile WAJIB (fail-closed). Pengecualian: laporan berfoto membawa tiket sekali pakai
  //    dari /api/upload-photo, karena token Turnstile-nya sudah terpakai saat unggah.
  const reportTicket = String(body?.report_ticket || '').trim();
  const usesTicket = action === 'create' && reportTicket !== '';
  if (usesTicket) {
    if (!/^[a-f0-9]{64}$/.test(reportTicket) || !String(body?.photo_file_name || '').trim()) {
      return jsonResponse({ ok: false, error: 'Tiket unggahan tidak valid.' }, 400);
    }
  } else {
    const tsCheck = await verifyTurnstileStrict(env, body.turnstile_token, remoteIp);
    if (!tsCheck.ok) {
      return jsonResponse({ ok: false, error: tsCheck.error }, tsCheck.status);
    }
  }

  const hashSecret = env.REPORT_HASH_SECRET || env.SUPABASE_SERVICE_ROLE_KEY || 'fallback-salt';
  const actorHash = await hmacSha256Hex(hashSecret, `tok:${rawDeviceToken}`);
  const ipHash = remoteIp ? await hmacSha256Hex(hashSecret, `ip:${remoteIp}`) : null;

  try {
    // 2. Rate limit persisten di database (per token & per HMAC IP; batas IP lebih longgar untuk CGNAT)
    const rateConfig =
      action === 'create'
        ? { maxPerToken: 5, maxPerIp: 15, windowMinutes: 60 }
        : action === 'vote'
          ? { maxPerToken: 20, maxPerIp: 60, windowMinutes: 60 }
          : { maxPerToken: 10, maxPerIp: 30, windowMinutes: 60 };

    const rl = await checkAndRecordDbRateLimit(env, supabaseAdminRest, {
      action,
      tokenHash: actorHash,
      ipHash,
      ...rateConfig
    });
    if (!rl.ok) {
      return jsonResponse({ ok: false, error: rl.error }, rl.status);
    }

    if (action === 'create') {
      const lat = Number(body.latitude);
      const lng = Number(body.longitude);
      if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -3.2 || lat > -2.8 || lng < 104.5 || lng > 105.0) {
        return jsonResponse({ ok: false, error: 'Koordinat harus berada di dalam wilayah Kota Palembang.' }, 400);
      }

      const locationName = String(body.location_name || '').trim().slice(0, 120);
      if (locationName.length < 3) {
        return jsonResponse({ ok: false, error: 'Nama lokasi minimal 3 karakter.' }, 400);
      }

      const depthCategory = String(body.depth_category || '').trim();
      const depthMeta = DEPTH_MAP[depthCategory];
      if (!depthMeta) {
        return jsonResponse({ ok: false, error: 'Pilihan perkiraan kedalaman tidak valid.' }, 400);
      }

      // Tolak URL foto bebas dari klien; wajib nama file sah dari /api/upload-photo
      if (body.photo_url && String(body.photo_url).trim() !== '') {
        return jsonResponse(
          { ok: false, error: 'URL foto langsung tidak diizinkan. Unggah foto melalui /api/upload-photo.' },
          400
        );
      }

      const photoFileName = String(body.photo_file_name || '').trim();
      if (photoFileName) {
        if (!usesTicket) {
          return jsonResponse({ ok: false, error: 'Tiket unggahan foto tidak ditemukan. Unggah ulang foto.' }, 400);
        }
        if (!SAFE_PHOTO_FILENAME_RE.test(photoFileName)) {
          return jsonResponse({ ok: false, error: 'Nama file foto tidak valid.' }, 400);
        }
        // Hanguskan tiket dalam satu UPDATE atomik: permintaan kedua tidak akan menemukan baris
        const ticketHash = await hmacSha256Hex(hashSecret, `ticket:${reportTicket}`);
        const consumed =
          (await supabaseAdminRest(
            env,
            `uploaded_photos?file_name=eq.${encodeURIComponent(photoFileName)}` +
              `&ticket_hash=eq.${ticketHash}&actor_hash=eq.${actorHash}&used_by_report_id=is.null` +
              `&ticket_expires_at=gt.${encodeURIComponent(new Date().toISOString())}&select=file_name`,
            { method: 'PATCH', prefer: 'return=representation', body: { ticket_hash: null } }
          )) || [];
        if (consumed.length !== 1) {
          return jsonResponse(
            { ok: false, error: 'Tiket unggahan sudah dipakai atau kedaluwarsa. Verifikasi ulang lalu kirim lagi.' },
            409
          );
        }
      }

      const description = String(body.description || '').trim().slice(0, 500);
      // Dihitung di server: laporan berada <= 500 m dari titik rawan yang terdata
      await muatTitikRawan(env, supabaseAdminRest);
      const inRiskZone = Boolean(titikRawanTerdekat(lat, lng)?.dekat);
      const expiresAt = new Date(Date.now() + 3 * 60 * 60 * 1000).toISOString();

      const record = {
        location_name: locationName,
        latitude: Number(lat.toFixed(6)),
        longitude: Number(lng.toFixed(6)),
        severity: depthMeta.severity,
        water_depth_cm: depthMeta.depthCm,
        depth_category: depthCategory,
        description,
        // Foto baru dipublikasikan oleh /api/admin-moderation setelah ditinjau pengelola
        photo_url: '',
        status: 'active',
        is_verified: false,
        still_flooded_count: 1,
        receded_count: 0,
        in_risk_zone: inRiskZone,
        expires_at: expiresAt,
        reporter_hash: actorHash,
        ip_hash: ipHash
      };

      const inserted = await supabaseAdminRest(
        env,
        `flood_reports?select=${PUBLIC_REPORT_COLUMNS}`,
        {
          method: 'POST',
          prefer: 'return=representation',
          body: [record]
        }
      );

      const createdReport = inserted?.[0] || null;
      if (photoFileName && createdReport?.id) {
        await supabaseAdminRest(
          env,
          `uploaded_photos?file_name=eq.${encodeURIComponent(photoFileName)}`,
          {
            method: 'PATCH',
            body: { used_by_report_id: createdReport.id }
          }
        );
      }

      const laporan = createdReport && (await segarkanPendukung(env, createdReport));
      if (photoFileName && laporan) {
        await diLatar(context, () => mintaTinjauanFoto(env, supabaseAdminRest, laporan, photoFileName));
      }

      return jsonResponse({ ok: true, data: laporan, photoPendingReview: Boolean(photoFileName) }, 201);
    }

    if (action === 'vote') {
      const reportId = String(body.report_id || '').trim();
      const vote = String(body.vote || '').trim();
      if (!reportId || !['still', 'receded'].includes(vote)) {
        return jsonResponse({ ok: false, error: 'Parameter suara tidak valid.' }, 400);
      }

      const existingRows = await supabaseAdminRest(
        env,
        `flood_reports?id=eq.${encodeURIComponent(reportId)}&select=${PUBLIC_REPORT_COLUMNS}`
      );
      const report = existingRows?.[0];
      if (!report) {
        return jsonResponse({ ok: false, error: 'Laporan tidak ditemukan.' }, 404);
      }

      // Tolak vote jika laporan bukan 'active' atau sudah kedaluwarsa (HTTP 409)
      const nowMs = Date.now();
      const currentExpMs = report.expires_at ? Date.parse(report.expires_at) : 0;
      if (report.status !== 'active' || !Number.isFinite(currentExpMs) || currentExpMs <= nowMs) {
        return jsonResponse(
          { ok: false, error: 'Laporan ini sudah surut, disembunyikan, atau kedaluwarsa sehingga tidak dapat divote lagi.' },
          409
        );
      }

      await supabaseAdminRest(
        env,
        'flood_report_votes?on_conflict=report_id,actor_hash',
        {
          method: 'POST',
          prefer: 'resolution=merge-duplicates',
          body: {
            report_id: reportId,
            actor_hash: actorHash,
            ip_hash: ipHash,
            vote,
            updated_at: new Date(nowMs).toISOString()
          }
        }
      );

      const allVotes =
        (await supabaseAdminRest(
          env,
          `flood_report_votes?report_id=eq.${encodeURIComponent(reportId)}&select=actor_hash,ip_hash,vote`
        )) || [];

      const stillVotes = allVotes.filter((v) => v.vote === 'still');
      const recededVotes = allVotes.filter((v) => v.vote === 'receded');

      // Status 'receded' membutuhkan minimal 2 token berbeda DAN 2 IP berbeda
      const distinctRecededTokens = new Set(recededVotes.map((v) => v.actor_hash).filter(Boolean));
      const distinctRecededIps = new Set(recededVotes.map((v) => v.ip_hash).filter(Boolean));
      const shouldRecede = distinctRecededTokens.size >= 2 && distinctRecededIps.size >= 2;

      const nextStill = Math.max(1, 1 + stillVotes.length);
      const nextReceded = recededVotes.length;
      const nextStatus = shouldRecede ? 'receded' : 'active';

      const patch = {
        still_flooded_count: nextStill,
        receded_count: nextReceded,
        status: nextStatus
      };

      // Perpanjang masa berlaku maks 12 jam total sejak created_at (tidak boleh hidup selamanya)
      if (vote === 'still' && nextStatus === 'active') {
        const createdMs = Date.parse(report.created_at) || nowMs;
        const maxExpMs = createdMs + MAX_REPORT_LIFETIME_MS;
        const candidateExp = Math.min(Math.max(nowMs + 2 * 60 * 60 * 1000, currentExpMs), maxExpMs);
        patch.expires_at = new Date(candidateExp).toISOString();
      }

      const updated = await supabaseAdminRest(
        env,
        `flood_reports?id=eq.${encodeURIComponent(reportId)}&select=${PUBLIC_REPORT_COLUMNS}`,
        {
          method: 'PATCH',
          prefer: 'return=representation',
          body: patch
        }
      );

      return jsonResponse({
        ok: true,
        data: await segarkanPendukung(env, updated?.[0] || { ...report, ...patch }),
        autoReceded: shouldRecede
      });
    }

    if (action === 'flag') {
      const reportId = String(body.report_id || '').trim();
      const reason = String(body.reason || 'Konten tidak pantas / laporan keliru').trim().slice(0, 200);
      if (!reportId) {
        return jsonResponse({ ok: false, error: 'ID laporan kosong.' }, 400);
      }

      const aduanLama = await supabaseAdminRest(
        env,
        `report_flags?report_id=eq.${encodeURIComponent(reportId)}&select=id&limit=1`
      );
      await supabaseAdminRest(
        env,
        'report_flags?on_conflict=report_id,actor_hash',
        {
          method: 'POST',
          prefer: 'resolution=merge-duplicates',
          body: {
            report_id: reportId,
            actor_hash: actorHash,
            reason
          }
        }
      );

      if (!aduanLama?.length) {
        await diLatar(context, async () => {
          const [laporan] = (await supabaseAdminRest(
            env,
            `flood_reports?id=eq.${encodeURIComponent(reportId)}&select=${PUBLIC_REPORT_COLUMNS}`
          )) || [];
          if (laporan) await kabarkanAduan(env, supabaseAdminRest, laporan, reason);
        });
      }

      return jsonResponse({ ok: true, message: 'Laporan konten diterima untuk ditinjau pengelola.' });
    }

    return jsonResponse({ ok: false, error: 'Aksi tidak dikenali.' }, 400);
  } catch (err) {
    return jsonResponse({ ok: false, error: err?.message || 'Gagal memproses permintaan' }, 500);
  }
}
