/**
 * Utilitas keamanan sisi server (Cloudflare Pages Functions):
 * - HMAC-SHA256 (perangkat & IP)
 * - Verifikasi Turnstile fail-closed di produksi
 * - Rate limit berbasis database Supabase (rate_limit_events) per token & per HMAC IP
 * - Retensi otomatis hash IP maksimal 7 hari
 */

export async function hmacSha256Hex(secret, value) {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(String(secret)),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(String(value)));
  return Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function isProductionEnv(env) {
  return env?.ALLOW_DEV_NO_TURNSTILE !== 'true' && env?.NODE_ENV !== 'development';
}

/**
 * Verifikasi Cloudflare Turnstile secara ketat.
 * Di produksi, WAJIB gagal (HTTP 503) jika TURNSTILE_SECRET_KEY belum dipasang.
 */
export async function verifyTurnstileStrict(env, token, remoteIp, fetchImpl = fetch) {
  const secret = String(env?.TURNSTILE_SECRET_KEY || '').trim();
  if (!secret) {
    if (isProductionEnv(env)) {
      return {
        ok: false,
        status: 503,
        error: 'Verifikasi anti-bot (Turnstile) belum dikonfigurasi di server produksi.'
      };
    }
    return { ok: true, status: 200 };
  }

  const cleanToken = String(token || '').trim();
  if (!cleanToken) {
    return {
      ok: false,
      status: 400,
      error: 'Selesaikan verifikasi anti-bot (Turnstile) terlebih dahulu.'
    };
  }

  const form = new URLSearchParams();
  form.append('secret', secret);
  form.append('response', cleanToken);
  if (remoteIp && remoteIp !== 'unknown') form.append('remoteip', remoteIp);

  try {
    const res = await fetchImpl('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      body: form
    });
    if (!res.ok) {
      return { ok: false, status: 502, error: 'Gagal menghubungi verifikasi anti-bot.' };
    }
    const data = await res.json();
    if (!data?.success) {
      return { ok: false, status: 403, error: 'Verifikasi anti-bot gagal. Silakan muat ulang dan coba lagi.' };
    }
    return { ok: true, status: 200 };
  } catch {
    return { ok: false, status: 502, error: 'Verifikasi anti-bot tidak dapat dijangkau.' };
  }
}

/**
 * Rate limit persisten di tabel public.rate_limit_events (per token & per HMAC IP).
 * Batas IP dibuat lebih longgar untuk mengakomodasi CGNAT operator seluler.
 * Retensi 7 hari dijalankan oleh purgeOldIdentifiers() dari cron 15 menit.
 */
export async function checkAndRecordDbRateLimit(
  env,
  supabaseRestFn,
  { action, tokenHash, ipHash, maxPerToken, maxPerIp, windowMinutes = 60 }
) {
  const windowCutoff = new Date(Date.now() - windowMinutes * 60 * 1000).toISOString();

  const tokenEvents =
    (await supabaseRestFn(
      env,
      `rate_limit_events?action=eq.${encodeURIComponent(action)}&subject_type=eq.token&subject_hash=eq.${encodeURIComponent(tokenHash)}&created_at=gte.${encodeURIComponent(windowCutoff)}&select=id`
    )) || [];

  if (tokenEvents.length >= maxPerToken) {
    return {
      ok: false,
      status: 429,
      error: `Batas ${action} tercapai untuk perangkat ini (${maxPerToken}x per ${windowMinutes} menit). Coba lagi nanti.`
    };
  }

  if (ipHash) {
    const ipEvents =
      (await supabaseRestFn(
        env,
        `rate_limit_events?action=eq.${encodeURIComponent(action)}&subject_type=eq.ip&subject_hash=eq.${encodeURIComponent(ipHash)}&created_at=gte.${encodeURIComponent(windowCutoff)}&select=id`
      )) || [];

    if (ipEvents.length >= maxPerIp) {
      return {
        ok: false,
        status: 429,
        error: `Terlalu banyak aktivitas dari jaringan ini. Coba lagi nanti.`
      };
    }
  }

  const rowsToInsert = [{ action, subject_type: 'token', subject_hash: tokenHash }];
  if (ipHash) {
    rowsToInsert.push({ action, subject_type: 'ip', subject_hash: ipHash });
  }

  await supabaseRestFn(env, 'rate_limit_events', {
    method: 'POST',
    body: rowsToInsert
  });

  return { ok: true, status: 200 };
}

/** Tiket acak sekali pakai sebagai bukti bahwa Turnstile sudah lolos saat unggah foto. */
export function createTicket() {
  return Array.from(crypto.getRandomValues(new Uint8Array(32)))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export const TICKET_TTL_MS = 10 * 60 * 1000;

/**
 * Hapus penanda IP & perangkat yang lebih tua dari 7 hari (fungsi SQL purge_old_identifiers).
 * Dipanggil cron 15 menit lewat /api/telegram-dispatch, tidak bergantung pada lalu lintas warga.
 */
export async function purgeOldIdentifiers(env, supabaseRestFn) {
  return supabaseRestFn(env, 'rpc/purge_old_identifiers', { method: 'POST', body: {} });
}

/** Hapus foto yang diunggah lebih dari 2 jam lalu tetapi tidak punya laporan. */
export async function cleanupOrphanPhotos(env, supabaseRestFn, limit = 10) {
  const baseUrl = env.SUPABASE_URL || env.VITE_SUPABASE_URL;
  const serviceKey = env.SUPABASE_SERVICE_ROLE_KEY;
  const twoHoursAgo = new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString();
  const orphans =
    (await supabaseRestFn(
      env,
      `uploaded_photos?used_by_report_id=is.null&created_at=lt.${encodeURIComponent(twoHoursAgo)}&select=file_name&limit=${limit}`
    )) || [];
  const headers = { apikey: serviceKey };
  if (!serviceKey.startsWith('sb_secret_')) headers.Authorization = `Bearer ${serviceKey}`;

  let removed = 0;
  for (const row of orphans) {
    const res = await fetch(
      `${baseUrl}/storage/v1/object/report-photos/${encodeURIComponent(row.file_name)}`,
      { method: 'DELETE', headers }
    );
    // Catatan hanya dihapus jika berkasnya benar-benar terhapus atau memang sudah tidak ada
    if (res.ok || res.status === 404 || res.status === 400) {
      await supabaseRestFn(env, `uploaded_photos?file_name=eq.${encodeURIComponent(row.file_name)}`, {
        method: 'DELETE'
      });
      removed += 1;
    }
  }
  return removed;
}
