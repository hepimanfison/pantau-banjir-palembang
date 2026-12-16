/**
 * Cloudflare Pages Function: Gerbang Aman Laporan, Suara & Moderasi Warga (Bagian 7)
 * Endpoint: POST /api/reports
 *
 * Aksi yang didukung:
 * - action: 'create' -> Validasi server, rate limit (maks 5/perangkat/jam), HMAC-SHA256 reporter_hash, Turnstile opsional
 * - action: 'vote'   -> Upsert 1 perangkat 1 suara di flood_report_votes, hitung ulang total, perpanjang expires_at (+2 jam) atau flip surut (>=2)
 * - action: 'flag'   -> Catat laporan konten bermasalah di report_flags
 *
 * Kompatibel dengan kunci Supabase baru (sb_secret_...) maupun legacy service_role JWT.
 */

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Content-Type': 'application/json; charset=utf-8'
};

const PUBLIC_REPORT_COLUMNS = [
  'id',
  'created_at',
  'expires_at',
  'location_name',
  'latitude',
  'longitude',
  'severity',
  'water_depth_cm',
  'depth_category',
  'description',
  'photo_url',
  'status',
  'is_verified',
  'still_flooded_count',
  'receded_count',
  'in_risk_zone'
].join(',');

const DEPTH_MAP = {
  mata_kaki: { depthCm: 10, severity: 'low' },
  betis: { depthCm: 30, severity: 'medium' },
  lutut: { depthCm: 50, severity: 'medium' },
  paha_lebih: { depthCm: 75, severity: 'high' },
  tidak_tahu: { depthCm: 0, severity: 'medium' }
};

function jsonResponse(payload, status = 200) {
  return new Response(JSON.stringify(payload), { status, headers: CORS_HEADERS });
}

async function hmacSha256Hex(secret, value) {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(value));
  return Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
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

async function verifyTurnstileIfConfigured(env, token, remoteIp) {
  if (!env.TURNSTILE_SECRET_KEY) return true;
  if (!token) return false;
  const form = new URLSearchParams();
  form.append('secret', env.TURNSTILE_SECRET_KEY);
  form.append('response', token);
  if (remoteIp) form.append('remoteip', remoteIp);
  const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
    method: 'POST',
    body: form
  });
  if (!res.ok) return false;
  const data = await res.json();
  return Boolean(data?.success);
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
  const rawDeviceToken = String(body?.device_token || '').trim();
  if (!rawDeviceToken || rawDeviceToken.length < 8 || rawDeviceToken.length > 128) {
    return jsonResponse({ ok: false, error: 'Token perangkat tidak valid' }, 400);
  }

  const hashSecret = env.REPORT_HASH_SECRET || env.SUPABASE_SERVICE_ROLE_KEY || 'fallback-salt';
  const actorHash = await hmacSha256Hex(hashSecret, rawDeviceToken);

  try {
    if (action === 'create') {
      const remoteIp = request.headers.get('CF-Connecting-IP') || '';
      const turnstileOk = await verifyTurnstileIfConfigured(env, body.turnstile_token, remoteIp);
      if (!turnstileOk) {
        return jsonResponse({ ok: false, error: 'Verifikasi anti-bot gagal. Silakan coba lagi.' }, 403);
      }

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

      const description = String(body.description || '').trim().slice(0, 500);
      const photoUrl = String(body.photo_url || '').trim().slice(0, 500);
      const inRiskZone = Boolean(body.in_risk_zone);

      // Rate limit: maksimal 5 laporan per perangkat dalam 1 jam terakhir
      const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000).toISOString();
      const recentByActor =
        (await supabaseAdminRest(
          env,
          `flood_reports?reporter_hash=eq.${encodeURIComponent(actorHash)}&created_at=gte.${encodeURIComponent(oneHourAgo)}&select=id`
        )) || [];

      if (recentByActor.length >= 5) {
        return jsonResponse(
          { ok: false, error: 'Batas pengiriman tercapai (maksimal 5 laporan per perangkat per jam). Coba lagi nanti.' },
          429
        );
      }

      const expiresAt = new Date(Date.now() + 3 * 60 * 60 * 1000).toISOString();
      const record = {
        location_name: locationName,
        latitude: Number(lat.toFixed(6)),
        longitude: Number(lng.toFixed(6)),
        severity: depthMeta.severity,
        water_depth_cm: depthMeta.depthCm,
        depth_category: depthCategory,
        description,
        photo_url: photoUrl,
        status: 'active',
        is_verified: false,
        still_flooded_count: 1,
        receded_count: 0,
        in_risk_zone: inRiskZone,
        expires_at: expiresAt,
        reporter_hash: actorHash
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

      return jsonResponse({ ok: true, data: inserted?.[0] || null }, 201);
    }

    if (action === 'vote') {
      const reportId = String(body.report_id || '').trim();
      const vote = String(body.vote || '').trim();
      if (!reportId || !['still', 'receded'].includes(vote)) {
        return jsonResponse({ ok: false, error: 'Parameter suara tidak valid.' }, 400);
      }

      // Ambil laporan saat ini
      const existingRows = await supabaseAdminRest(
        env,
        `flood_reports?id=eq.${encodeURIComponent(reportId)}&select=${PUBLIC_REPORT_COLUMNS}`
      );
      const report = existingRows?.[0];
      if (!report) {
        return jsonResponse({ ok: false, error: 'Laporan tidak ditemukan.' }, 404);
      }

      // Upsert suara unik per perangkat di flood_report_votes (boleh ubah suara)
      await supabaseAdminRest(
        env,
        'flood_report_votes?on_conflict=report_id,actor_hash',
        {
          method: 'POST',
          prefer: 'resolution=merge-duplicates',
          body: {
            report_id: reportId,
            actor_hash: actorHash,
            vote,
            updated_at: new Date().toISOString()
          }
        }
      );

      // Hitung ulang total suara dari tabel flood_report_votes
      const allVotes =
        (await supabaseAdminRest(
          env,
          `flood_report_votes?report_id=eq.${encodeURIComponent(reportId)}&select=vote`
        )) || [];

      const stillVotes = allVotes.filter((v) => v.vote === 'still').length;
      const recededVotes = allVotes.filter((v) => v.vote === 'receded').length;

      // Pelapor awal dihitung sebagai 1 suara 'still' dasar
      const nextStill = Math.max(1, 1 + stillVotes);
      const nextReceded = recededVotes;
      const shouldRecede = nextReceded >= 2;
      const nextStatus = shouldRecede ? 'receded' : 'active';

      const patch = {
        still_flooded_count: nextStill,
        receded_count: nextReceded,
        status: nextStatus
      };
      if (vote === 'still') {
        const candidateExp = Date.now() + 2 * 60 * 60 * 1000;
        const currentExp = report.expires_at ? Date.parse(report.expires_at) : 0;
        patch.expires_at = new Date(Math.max(candidateExp, currentExp)).toISOString();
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
        data: updated?.[0] || { ...report, ...patch },
        autoReceded: shouldRecede && report.status !== 'receded'
      });
    }

    if (action === 'flag') {
      const reportId = String(body.report_id || '').trim();
      const reason = String(body.reason || 'Konten tidak pantas / laporan keliru').trim().slice(0, 200);
      if (!reportId) {
        return jsonResponse({ ok: false, error: 'ID laporan kosong.' }, 400);
      }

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

      return jsonResponse({ ok: true, message: 'Laporan konten diterima untuk ditinjau pengelola.' });
    }

    return jsonResponse({ ok: false, error: 'Aksi tidak dikenali.' }, 400);
  } catch (err) {
    return jsonResponse({ ok: false, error: err?.message || 'Gagal memproses permintaan' }, 500);
  }
}
