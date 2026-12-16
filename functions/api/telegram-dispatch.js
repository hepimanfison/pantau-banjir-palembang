import { classifyBmkgAlertRegion } from '../../src/lib/bmkgRegion.js';

/**
 * Cloudflare Pages Function: Pengirim Notifikasi Otomatis Bot Telegram (B4)
 * Endpoint: POST /api/telegram-dispatch (dilindungi header Authorization: Bearer <CRON_SECRET>)
 *
 * Dapat dipanggil berkala setiap 10-15 menit melalui cron gratis (mis. cron-job.org / GitHub Actions)
 * atau Cloudflare Worker Cron.
 *
 * Aturan B4 yang diterapkan:
 * - Laporan tunggal TIDAK memicu notifikasi massal; minimal 2+ laporan aktif dalam radius 200 m & 60 menit (atau peringatan BMKG Palembang).
 * - Cooldown 2 jam per kejadian per lokasi agar tidak spam.
 * - Menggunakan Gemini Free Tier untuk menyapa nama pengguna secara personal berdasarkan data nyata,
 *   dengan fallback otomatis ke template baku jika Gemini tidak tersedia/timeout.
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

function buildReportClusters(reports) {
  // Kelompokkan laporan aktif dalam 60 menit terakhir dan radius 200 m
  const cutoff60m = Date.now() - 60 * 60 * 1000;
  const recent = reports.filter((r) => Date.parse(r.created_at) >= cutoff60m);
  const visited = new Set();
  const clusters = [];

  for (const r of recent) {
    if (visited.has(r.id)) continue;
    const members = recent.filter(
      (other) => haversineKm(r.latitude, r.longitude, other.latitude, other.longitude) <= 0.2
    );
    members.forEach((m) => visited.add(m.id));
    if (members.length >= 2) {
      clusters.push({
        key: `cluster-${r.latitude.toFixed(3)}-${r.longitude.toFixed(3)}`,
        count: members.length,
        lat: r.latitude,
        lng: r.longitude,
        locationName: r.location_name || 'sekitar titik laporan',
        latestAt: members[0].created_at
      });
    }
  }
  return clusters;
}

async function personalizeWithGemini(env, { firstName, label, eventSummary }) {
  const apiKey = env.GEMINI_API_KEY;
  if (!apiKey) return null;

  const prompt = `Tulis pesan notifikasi Telegram yang sangat singkat (maks 4 kalimat, bahasa Indonesia natural & peduli) untuk menyapa "${firstName || 'Warga'}" terkait lokasi pantauan "${label}".
Fakta kejadian:
${eventSummary}

Aturan ketat:
- Sebutkan jenis data (laporan warga belum diverifikasi petugas / peringatan BMKG) dan waktunya.
- JANGAN pernah bilang jalan "aman" atau "bisa dilewati".
- Akhiri dengan ajakan cek peta terbaru sebelum berangkat.`;

  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 5000);
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        signal: ctrl.signal,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { temperature: 0.25, maxOutputTokens: 220 }
        })
      }
    );
    clearTimeout(timer);
    if (!res.ok) return null;
    const data = await res.json();
    return data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || null;
  } catch {
    return null;
  }
}

export async function onRequestPost(context) {
  const { request, env } = context;
  const cronSecret = env?.CRON_SECRET;
  const authHeader = request.headers.get('Authorization') || '';

  if (!cronSecret || authHeader !== `Bearer ${cronSecret}`) {
    return new Response(JSON.stringify({ ok: false, error: 'Unauthorized' }), {
      status: 401,
      headers: { 'Content-Type': 'application/json' }
    });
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
      (await supabaseRest(
        env,
        'telegram_subscriptions?is_paused=eq.false&select=*'
      )) || [];

    if (!subs.length) {
      return new Response(JSON.stringify({ ok: true, sent: 0, reason: 'no_subscribers' }), {
        headers: { 'Content-Type': 'application/json' }
      });
    }

    const cutoff3h = new Date(Date.now() - 3 * 60 * 60 * 1000).toISOString();
    const reports =
      (await supabaseRest(
        env,
        `flood_reports?status=eq.active&created_at=gte.${encodeURIComponent(cutoff3h)}&select=id,latitude,longitude,location_name,created_at&order=created_at.desc&limit=100`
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
            summary: `${hit.count} warga melaporkan genangan di ${hit.locationName}, sekitar ${distLabel} dari ${sub.label}. Laporan terakhir ${formatWib(new Date(hit.latestAt))}. Status: belum diverifikasi petugas.`,
            fallback:
              `🟠 Laporan genangan dekat ${sub.label}\n` +
              `Halo ${sub.first_name || 'Warga'}, ${hit.count} warga melaporkan genangan di ${hit.locationName}, sekitar ${distLabel} dari lokasi Anda.\n` +
              `Laporan terakhir: ${formatWib(new Date(hit.latestAt))}\n` +
              `Status: belum diverifikasi petugas\n\n` +
              `Cek kondisi terbaru sebelum berangkat:\n${SITE_URL}`
          };
        }
      }

      if (!triggeredEvent && sub.notify_bmkg && bmkgPalembang.length > 0) {
        const alert = bmkgPalembang[0];
        triggeredEvent = {
          eventKey: `bmkg-${alert.link || alert.title}`.slice(0, 80),
          summary: `Peringatan Dini BMKG berdampak ke Kota Palembang: ${alert.title}. Sumber: BMKG (${formatWib()}).`,
          fallback:
            `🔴 Peringatan Dini BMKG — Kota Palembang\n` +
            `Halo ${sub.first_name || 'Warga'}, ada peringatan cuaca aktif untuk wilayah Palembang dekat ${sub.label}:\n` +
            `${alert.title}\n\n` +
            `Sumber: BMKG • Dicek ${formatWib()}\nCek peta terbaru:\n${SITE_URL}`
        };
      }

      if (!triggeredEvent) continue;

      // Cooldown 2 jam untuk kejadian yang sama
      const lastNotifiedMs = sub.last_notified_at ? Date.parse(sub.last_notified_at) : 0;
      if (sub.last_event_key === triggeredEvent.eventKey && nowMs - lastNotifiedMs < COOLDOWN_MS) {
        continue;
      }

      const aiMsg = await personalizeWithGemini(env, {
        firstName: sub.first_name,
        label: sub.label,
        eventSummary: triggeredEvent.summary
      });

      const finalText = aiMsg ? `${aiMsg}\n\nCek peta terbaru:\n${SITE_URL}` : triggeredEvent.fallback;

      const tgRes = await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chat_id: sub.telegram_chat_id, text: finalText })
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
      JSON.stringify({ ok: true, sent: sentCount, checked_subs: subs.length, clusters: clusters.length }),
      { headers: { 'Content-Type': 'application/json' } }
    );
  } catch (err) {
    return new Response(JSON.stringify({ ok: false, error: err?.message || 'Dispatch error' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' }
    });
  }
}
