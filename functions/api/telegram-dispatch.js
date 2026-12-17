import { verifyAdminJwt } from '../../src/lib/adminAuth.js';
import { classifyBmkgAlertRegion } from '../../src/lib/bmkgRegion.js';
import { muatTitikRawan } from '../../src/lib/titikRawan.js';
import { ambilNilaiHujan, angkaMm, titikRawanDalamRadius } from '../../src/lib/potensiBanjir.js';
import { purgeOldIdentifiers, cleanupOrphanPhotos } from '../../src/lib/serverSecurity.js';

/**
 * Cloudflare Pages Function: Pengirim Notifikasi Otomatis Bot Telegram (V2.40)
 * Endpoint: POST /api/telegram-dispatch
 * Otorisasi: Bearer <CRON_SECRET> atau JWT Admin (app_metadata.role === 'admin')
 *
 * Aturan Keamanan V2.37:
 * - Minimal 3 pelapor BERBEDA berdasarkan reporter_hash dalam radius 200 m & 60 menit.
 * - Notifikasi bahaya WAJIB memakai template tetap TANPA AI (tidak mengirim nama pengguna
 *   maupun nama lokasi dari warga ke layanan AI / Gemini).
 * - Laporan warga: cooldown 2 jam per kejadian per lokasi.
 * - Potensi banjir (default): prakiraan hujan lebat + ada titik rawan dalam radius warga, jeda 12 jam.
 * - Peringatan BMKG (pilihan, lewat /bmkg): SEKALI per pelanggan untuk tiap nomor peringatan (kolom bmkg_sent).
 *   Dikirim lagi hanya jika BMKG menerbitkan nomor baru atau mengubah masa berlakunya.
 */

const SITE_URL = 'https://pantau-banjir-palembang.pages.dev';
const POTENSI_COOLDOWN_MS = 12 * 60 * 60 * 1000; // 12 jam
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

/**
 * Penanda tiap peringatan BMKG: "<nomor CAP>@<masa berlaku>".
 * JANGAN memakai alert.link: isinya infografis harian yang sama untuk semua peringatan hari itu.
 */
export function bmkgAlertKey(alert) {
  const sumber = `${alert.detail_xml_url || ''} ${alert.link || ''}`;
  const id = sumber.match(/([\w-]+)_alert\.xml/i)?.[1] || `${alert.title || ''}|${alert.pubDate || ''}`.slice(0, 120);
  return `${id}@${alert.expires || ''}`;
}

// Masa berlaku bisa kosong saat detail CAP gagal diambil; itu bukan peringatan baru.
export function isBmkgSent(sentKeys, key) {
  const pisah = (k) => [k.slice(0, k.lastIndexOf('@')), k.slice(k.lastIndexOf('@') + 1)];
  const [id, expires] = pisah(key);
  return sentKeys.some((k) => {
    const [idLama, expiresLama] = pisah(k);
    return idLama === id && (!expires || !expiresLama || expiresLama === expires);
  });
}

function masaBerlaku(alert) {
  const mulai = Date.parse(alert.effective || '');
  const akhir = Date.parse(alert.expires || '');
  if (!Number.isFinite(akhir)) return '';
  const jam = (ms) => formatWib(new Date(ms));
  return `Berlaku: ${Number.isFinite(mulai) ? `${jam(mulai).replace(' WIB', '')}–` : 'sampai '}${jam(akhir)}\n`;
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
    let failedCount = 0;
    const nowMs = Date.now();

    const kirim = async (chatId, text, filter, catatan) => {
      const tgRes = await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chat_id: chatId, text, link_preview_options: { is_disabled: true } })
      });
      if (!tgRes.ok) {
        failedCount += 1;
        return;
      }
      sentCount += 1;
      await supabaseRest(env, `telegram_subscriptions?${filter}`, {
        method: 'PATCH',
        body: { ...catatan, updated_at: new Date().toISOString() }
      });
    };

    for (const sub of subs) {
      // Kegagalan pada satu pelanggan tidak boleh menahan pelanggan lain
      try {
        if (sub.notify_reports && clusters.length > 0) {
          const hit = clusters
            .map((c) => ({ ...c, distKm: haversineKm(sub.latitude, sub.longitude, c.lat, c.lng) }))
            .filter((c) => c.distKm <= sub.radius_km)
            .sort((x, y) => x.distKm - y.distKm)[0];
          const lastNotifiedMs = sub.last_notified_at ? Date.parse(sub.last_notified_at) : 0;
          const masihCooldown = hit && sub.last_event_key === hit.key && nowMs - lastNotifiedMs < COOLDOWN_MS;

          if (hit && !masihCooldown) {
            const distLabel = hit.distKm < 1 ? `${Math.round(hit.distKm * 1000)} m` : `${hit.distKm.toFixed(1)} km`;
            // Template tetap tanpa AI & tanpa memasukkan teks bebas lokasi warga
            await kirim(
              sub.telegram_chat_id,
              `🟠 Laporan genangan dekat ${sub.label}\n` +
                `${hit.count} pelapor berbeda melaporkan genangan sekitar ${distLabel} dari titik pantauan Anda.\n` +
                `Laporan terakhir: ${formatWib(new Date(hit.latestAt))}\n` +
                `Status: belum diverifikasi petugas. Jangan menerobos genangan dalam atau berarus.\n\n` +
                `Cek kondisi terbaru di peta:\n${SITE_URL}`,
              `id=eq.${sub.id}`,
              { last_notified_at: new Date().toISOString(), last_event_key: hit.key }
            );
          }
        }
      } catch (err) {
        failedCount += 1;
        console.error('Notifikasi laporan ke satu pelanggan gagal:', err?.message);
      }
    }

    // Potensi banjir: satu pesan per akun, memuat semua lokasi pantauannya yang terdampak
    const nilai = subs.some((sub) => sub.notify_model) ? await ambilNilaiHujan() : null;
    const potensiAkun = new Map();
    if (nilai?.potensi) {
      await muatTitikRawan(env, supabaseRest);
      for (const sub of subs) {
        // Kolom belum ada (migrasi V2.40 belum jalan): jangan kirim, supaya tidak berulang tiap 15 menit
        if (!sub.notify_model || sub.last_potensi_at === undefined) continue;
        if (sub.last_potensi_at && nowMs - Date.parse(sub.last_potensi_at) < POTENSI_COOLDOWN_MS) continue;
        const titik = titikRawanDalamRadius(sub.latitude, sub.longitude, sub.radius_km);
        if (!titik.length) continue;
        const akun = potensiAkun.get(sub.telegram_chat_id) || { ids: [], label: new Set(), titik: new Map() };
        akun.ids.push(sub.id);
        akun.label.add(sub.label);
        titik.forEach((t) => akun.titik.set(t.id, t.name));
        potensiAkun.set(sub.telegram_chat_id, akun);
      }
    }
    for (const [chatId, akun] of potensiAkun) {
      const nama = [...akun.titik.values()];
      const sisa = nama.length - 4;
      try {
        await kirim(
          chatId,
          `🟡 Potensi genangan dekat ${[...akun.label].join(', ')}\n` +
            `Hujan cukup lebat diperkirakan sekitar ${nilai.jam} (~${angkaMm(nilai.mm)} mm dalam 3 jam).\n\n` +
            `Titik rawan dalam radius pantauan Anda:\n` +
            nama.slice(0, 4).map((n) => `• ${n}\n`).join('') +
            (sisa > 0 ? `• dan ${sisa} titik lain\n` : '') +
            `\nIni perkiraan model cuaca, belum tentu terjadi. Cek kondisi jalan sebelum berangkat.\n${SITE_URL}`,
          `id=in.(${akun.ids.join(',')})`,
          { last_potensi_at: new Date().toISOString() }
        );
      } catch (err) {
        failedCount += 1;
        console.error('Notifikasi potensi ke satu pelanggan gagal:', err?.message);
      }
    }

    // BMKG dihitung per akun Telegram: peringatannya sekota, jadi orang dengan beberapa lokasi
    // pantauan cukup menerima satu pesan. Tanpa kolom bmkg_sent (migrasi V2.38 belum jalan)
    // lebih baik tidak mengirim daripada mengulang tiap 15 menit.
    const perAkun = new Map();
    for (const sub of subs) {
      if (!sub.notify_bmkg || !Array.isArray(sub.bmkg_sent)) continue;
      perAkun.set(sub.telegram_chat_id, [
        ...new Set([...(perAkun.get(sub.telegram_chat_id) || []), ...sub.bmkg_sent])
      ]);
    }
    for (const [chatId, riwayat] of perAkun) {
      let sudah = riwayat;
      try {
        for (const alert of bmkgPalembang) {
          const key = bmkgAlertKey(alert);
          if (isBmkgSent(sudah, key)) continue;
          sudah = [...sudah, key].slice(-20);
          // Template tetap tanpa AI
          await kirim(
            chatId,
            `🔴 Peringatan Dini BMKG — Kota Palembang\n` +
              `${alert.title}\n${masaBerlaku(alert)}\n` +
              `Sumber: BMKG • Dicek ${formatWib()}\nCek peta terbaru:\n${SITE_URL}`,
            `telegram_chat_id=eq.${chatId}`,
            { bmkg_sent: sudah }
          );
        }
      } catch (err) {
        failedCount += 1;
        console.error('Notifikasi BMKG ke satu pelanggan gagal:', err?.message);
      }
    }

    return new Response(
      JSON.stringify({ ok: true, sent: sentCount, failed: failedCount, checked_subs: subs.length, clusters: clusters.length, potensi: nilai ? nilai.potensi : 'tidak dicek', hujan_3jam_mm: nilai ? Number(nilai.mm.toFixed(1)) : null, maintenance }),
      { headers: { 'Content-Type': 'application/json' } }
    );
  } catch (err) {
    return new Response(JSON.stringify({ ok: false, error: err?.message || 'Dispatch error' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' }
    });
  }
}
