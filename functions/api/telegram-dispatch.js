import { verifyAdminJwt } from '../../src/lib/adminAuth.js';
import { classifyBmkgAlertRegion } from '../../src/lib/bmkgRegion.js';
import { purgeOldIdentifiers, cleanupOrphanPhotos } from '../../src/lib/serverSecurity.js';

/**
 * Cloudflare Pages Function: Pengirim Notifikasi Otomatis Bot Telegram (V2.37)
 * Endpoint: POST /api/telegram-dispatch
 * Otorisasi: Bearer <CRON_SECRET> atau JWT Admin (app_metadata.role === 'admin')
 *
 * Aturan Keamanan V2.37:
 * - Minimal 3 pelapor BERBEDA berdasarkan reporter_hash dalam radius 200 m & 60 menit.
 * - Notifikasi bahaya WAJIB memakai template tetap TANPA AI (tidak mengirim nama pengguna
 *   maupun nama lokasi dari warga ke layanan AI / Gemini).
 * - Cooldown 2 jam per kejadian per lokasi.
 */

const SITE_URL = 'https://pantau-banjir-palembang.pages.dev';
const COOLDOWN_MS = 2 * 60 * 60 * 1000; // 2 jam

function haversineKm(lat1, lng1, lat2, lng2) {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function formatWib(date = new Date()) {
  return (
    date.toLocaleTimeString('id-ID', {
      timeZone: 'Asia/Jakarta',
      hour: '2-digit',
      minute: '2-digit'
    }) + ' WIB'
  );
}

async function supabaseRest(env, path, { method = 'GET', body } = {}) {
  const baseUrl = env.SUPABASE_URL || env.VITE_SUPABASE_URL;
  const serviceKey = env.SUPABASE_SERVICE_ROLE_KEY;
  const headers = {
    apikey: serviceKey,
    'Content-Type': 'application/json'
  };
  if (!serviceKey.startsWith('sb_secret_')) {
    headers.Authorization = `Bearer ${serviceKey}`;
  }
  const res = await fetch(`${baseUrl}/rest/v1/${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`Supabase ${res.status}: ${text}`);
  return text ? JSON.parse(text) : null;
}

export function buildReportClusters(reports) {
  const cutoff60m = Date.now() - 60 * 60 * 1000;
  const recent = (reports || []).filter((r) => Date.parse(r.created_at) >= cutoff60m);
  const visited = new Set();
  const clusters = [];

  for (const r of recent) {
    if (visited.has(r.id)) continue;
    const members = recent.filter(
      (other) => haversineKm(r.latitude, r.longitude, other.latitude, other.longitude) <= 0.2
    );

    // Hitung jumlah pelapor BERBEDA dari reporter_hash (minimal 3 pelapor berbeda)
    const distinctReporters = new Set(
      members.map((m) => String(m.reporter_hash || '').trim()).filter(Boolean)
    );
    // ... dan berasal dari minimal 2 jaringan. Laporan Telegram memakai penanda akun (tg:...).
    const distinctSources = new Set(
      members.map((m) => String(m.ip_hash || '').trim()).filter(Boolean)
    );
    if (distinctReporters.size >= 3 && distinctSources.size >= 2) {
      members.forEach((m) => visited.add(m.id));
      clusters.push({
        // Grid ~1 km supaya laporan baru di kejadian yang sama tidak melewati cooldown 2 jam
        key: `cluster-${r.latitude.toFixed(2)}-${r.longitude.toFixed(2)}`,
        count: distinctReporters.size,
        lat: r.latitude,
        lng: r.longitude,
        latestAt: members[0].created_at
      });
    }
  }
  return clusters;
}

export async function onRequestPost(context) {
  const { request, env } = context;
  const cronSecret = env?.CRON_SECRET;
  const authHeader = request.headers.get('Authorization') || '';

  const isCronAuthorized = Boolean(cronSecret && authHeader === `Bearer ${cronSecret}`);
  if (!isCronAuthorized) {
    const adminCheck = await verifyAdminJwt(request, env);
    if (!adminCheck.ok) {
      return new Response(JSON.stringify({ ok: false, error: adminCheck.error }), {
        status: adminCheck.status,
        headers: { 'Content-Type': 'application/json' }
      });
    }
  }

  // Retensi 7 hari & foto yatim berjalan tiap cron, walau bot belum aktif atau tidak ada pelanggan
  let maintenance = 'ok';
  try {
    await purgeOldIdentifiers(env, supabaseRest);
    await cleanupOrphanPhotos(env, supabaseRest, 25);
  } catch (err) {
    maintenance = 'gagal';
    console.error('Pembersihan data gagal:', err?.message);
  }

  const botToken = env?.TELEGRAM_BOT_TOKEN;
  if (!botToken) {
    return new Response(JSON.stringify({ ok: false, error: 'TELEGRAM_BOT_TOKEN belum dipasang' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' }
    });
  }

  const origin = new URL(request.url).origin;

  try {
    const subs =
      (await supabaseRest(env, 'telegram_subscriptions?is_paused=eq.false&select=*')) || [];

    if (!subs.length) {
      return new Response(JSON.stringify({ ok: true, sent: 0, reason: 'no_subscribers', maintenance }), {
        headers: { 'Content-Type': 'application/json' }
      });
    }

    const cutoff3h = new Date(Date.now() - 3 * 60 * 60 * 1000).toISOString();
    const reports =
      (await supabaseRest(
        env,
        `flood_reports?status=eq.active&created_at=gte.${encodeURIComponent(cutoff3h)}&select=id,latitude,longitude,created_at,reporter_hash,ip_hash&order=created_at.desc&limit=100`
      )) || [];

    const clusters = buildReportClusters(reports);

    let bmkgPalembang = [];
    try {
      const bmkgRes = await fetch(`${origin}/api/bmkg?type=alerts`);
      if (bmkgRes.ok) {
        const json = await bmkgRes.json();
        bmkgPalembang = (json?.alerts || []).filter((a) => classifyBmkgAlertRegion(a).affectsPalembang);
      }
    } catch {
      bmkgPalembang = [];
    }

    let sentCount = 0;
    const nowMs = Date.now();

    for (const sub of subs) {
      let triggeredEvent = null;

      if (sub.notify_reports && clusters.length > 0) {
        const hit = clusters
          .map((c) => ({ ...c, distKm: haversineKm(sub.latitude, sub.longitude, c.lat, c.lng) }))
          .filter((c) => c.distKm <= sub.radius_km)
          .sort((a, b) => a.distKm - b.distKm)[0];

        if (hit) {
          const distLabel = hit.distKm < 1 ? `${Math.round(hit.distKm * 1000)} m` : `${hit.distKm.toFixed(1)} km`;
          triggeredEvent = {
            eventKey: hit.key,
            // Template tetap tanpa AI & tanpa memasukkan teks bebas lokasi warga
            text:
              `🟠 Laporan genangan dekat ${sub.label}\n` +
              `${hit.count} pelapor berbeda melaporkan genangan sekitar ${distLabel} dari titik pantauan Anda.\n` +
              `Laporan terakhir: ${formatWib(new Date(hit.latestAt))}\n` +
              `Status: belum diverifikasi petugas. Jangan menerobos genangan dalam atau berarus.\n\n` +
              `Cek kondisi terbaru di peta:\n${SITE_URL}`
          };
        }
      }

      if (!triggeredEvent && sub.notify_bmkg && bmkgPalembang.length > 0) {
        const alert = bmkgPalembang[0];
        triggeredEvent = {
          eventKey: `bmkg-${alert.link || alert.title}`.slice(0, 80),
          // Template tetap tanpa AI
          text:
            `🔴 Peringatan Dini BMKG — Kota Palembang\n` +
            `Terdapat peringatan cuaca aktif untuk wilayah Palembang dekat ${sub.label}:\n` +
            `${alert.title}\n\n` +
            `Sumber: BMKG • Dicek ${formatWib()}\nCek peta terbaru:\n${SITE_URL}`
        };
      }

      if (!triggeredEvent) continue;

      const lastNotifiedMs = sub.last_notified_at ? Date.parse(sub.last_notified_at) : 0;
      if (sub.last_event_key === triggeredEvent.eventKey && nowMs - lastNotifiedMs < COOLDOWN_MS) {
        continue;
      }

      const tgRes = await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chat_id: sub.telegram_chat_id, text: triggeredEvent.text })
      });

      if (tgRes.ok) {
        sentCount += 1;
        await supabaseRest(env, `telegram_subscriptions?id=eq.${sub.id}`, {
          method: 'PATCH',
          body: {
            last_notified_at: new Date().toISOString(),
            last_event_key: triggeredEvent.eventKey,
            updated_at: new Date().toISOString()
          }
        });
      }
    }

    return new Response(
      JSON.stringify({ ok: true, sent: sentCount, checked_subs: subs.length, clusters: clusters.length, maintenance }),
      { headers: { 'Content-Type': 'application/json' } }
    );
  } catch (err) {
    return new Response(JSON.stringify({ ok: false, error: err?.message || 'Dispatch error' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' }
    });
  }
}
