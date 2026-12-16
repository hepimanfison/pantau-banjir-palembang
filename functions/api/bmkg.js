/**
 * Cloudflare Pages Function: Proxy & Sync Cache untuk Data Terbuka BMKG
 * - GET  /api/bmkg?type=alerts  -> Membaca snapshot BMKG CAP terbaru dari Supabase (disinkronkan tiap 15 menit via GitHub Actions),
 *                                  dicache 2 menit di Cloudflare Edge, bebas dari BMKG HTTP 429 pada IP Cloudflare.
 * - POST /api/bmkg              -> Endpoint internal (Authorization: Bearer CRON_SECRET) yang menerima RSS XML + detail CAP XML
 *                                  dari GitHub Actions runner, mem-parsing poligon Palembang, dan menyimpan ke tabel bmkg_alert_cache.
 */

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  'Content-Type': 'application/json; charset=utf-8'
};

const BMKG_SOURCE_URL = 'https://www.bmkg.go.id/alerts/nowcast/id';
const STALE_THRESHOLD_MS = 25 * 60 * 1000;

const BMKG_HEADERS = {
  'User-Agent': 'Mozilla/5.0 (compatible; PantauBanjirPalembang/2.22; +https://pantau-banjir-palembang.pages.dev)',
  Accept: 'application/rss+xml, application/xml, text/xml, application/json, */*'
};

const PALEMBANG_BOUNDARY_POLY = [
  [-2.885, 104.645],
  [-2.865, 104.760],
  [-2.900, 104.885],
  [-2.975, 104.890],
  [-3.065, 104.845],
  [-3.090, 104.745],
  [-3.055, 104.645],
  [-2.970, 104.620]
];

const PALEMBANG_SAMPLE_POINTS = [
  [-2.9761, 104.7754],
  [-2.9480, 104.7320],
  [-2.9150, 104.7100],
  [-2.9580, 104.8250],
  [-3.0250, 104.7900],
  [-3.0150, 104.7250],
  [-2.9900, 104.6850]
];

async function supabaseRest(env, path, { method = 'GET', body, prefer } = {}) {
  const baseUrl = env?.SUPABASE_URL || env?.VITE_SUPABASE_URL;
  const serviceKey = env?.SUPABASE_SERVICE_ROLE_KEY;
  if (!baseUrl || !serviceKey) return null;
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
  if (!res.ok) throw new Error(`Supabase ${res.status}: ${text}`);
  return text ? JSON.parse(text) : null;
}

function extractXmlTag(xml, tag) {
  const re = new RegExp(`<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`, 'i');
  const m = xml.match(re);
  if (!m) return '';
  return m[1].replace(/<!\[CDATA\[|\]\]>/g, '').trim();
}

function extractAllXmlTags(xml, tag) {
  const re = new RegExp(`<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`, 'gi');
  const out = [];
  let match;
  while ((match = re.exec(xml)) !== null) {
    const clean = match[1].replace(/<!\[CDATA\[|\]\]>/g, '').trim();
    if (clean) out.push(clean);
  }
  return out;
}

function parseCapPolygon(polyStr) {
  return polyStr
    .trim()
    .split(/\s+/)
    .map((pair) => {
      const parts = pair.split(',').map(Number);
      if (parts.length < 2 || !Number.isFinite(parts[0]) || !Number.isFinite(parts[1])) {
        return null;
      }
      return [parts[0], parts[1]];
    })
    .filter(Boolean);
}

function pointInPolygon(point, polygon) {
  if (!polygon || polygon.length < 3) return false;
  const [py, px] = point;
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const [iy, ix] = polygon[i];
    const [jy, jx] = polygon[j];
    const intersect = (iy > py) !== (jy > py) && px < ((jx - ix) * (py - iy)) / (jy - iy + 1e-12) + ix;
    if (intersect) inside = !inside;
  }
  return inside;
}

function segmentsIntersect(a, b, c, d) {
  const ccw = (p1, p2, p3) => (p3[0] - p1[0]) * (p2[1] - p1[1]) > (p2[0] - p1[0]) * (p3[1] - p1[1]);
  return ccw(a, c, d) !== ccw(b, c, d) && ccw(a, b, c) !== ccw(a, b, d);
}

function polygonsIntersectPalembang(capPolygon) {
  if (!capPolygon || capPolygon.length < 3) return false;
  for (const pt of PALEMBANG_SAMPLE_POINTS) {
    if (pointInPolygon(pt, capPolygon)) return true;
  }
  for (const pt of capPolygon) {
    if (pointInPolygon(pt, PALEMBANG_BOUNDARY_POLY)) return true;
  }
  for (let i = 0; i < capPolygon.length; i++) {
    const a = capPolygon[i];
    const b = capPolygon[(i + 1) % capPolygon.length];
    for (let j = 0; j < PALEMBANG_BOUNDARY_POLY.length; j++) {
      const c = PALEMBANG_BOUNDARY_POLY[j];
      const d = PALEMBANG_BOUNDARY_POLY[(j + 1) % PALEMBANG_BOUNDARY_POLY.length];
      if (segmentsIntersect(a, b, c, d)) return true;
    }
  }
  return false;
}

function parseSumselAlerts(rssXml) {
  const items = [];
  const itemMatches = rssXml.match(/<item>[\s\S]*?<\/item>/gi) || [];
  for (const itemXml of itemMatches) {
    const title = extractXmlTag(itemXml, 'title');
    const description = extractXmlTag(itemXml, 'description');
    const link = extractXmlTag(itemXml, 'link');
    const pubDate = extractXmlTag(itemXml, 'pubDate');
    const combined = `${title} ${description}`.toLowerCase();
    if (combined.includes('sumatera selatan') || combined.includes('palembang')) {
      items.push({ title, description, link, pubDate });
    }
  }
  return items;
}

function parseCapDetailXml(item, capXml, detailUrl, nowMs = Date.now()) {
  const fallbackAffects = `${item.title || ''} ${item.description || ''}`.toLowerCase().includes('palembang');
  const base = {
    title: item.title,
    description: item.description,
    link: item.link,
    pubDate: item.pubDate,
    effective: null,
    onset: null,
    expires: null,
    areaDesc: '',
    affects_palembang: fallbackAffects,
    area_match_method: 'text_fallback',
    is_expired: false,
    is_cancelled: false
  };

  if (!capXml || !capXml.includes('<alert')) return base;

  const msgType = extractXmlTag(capXml, 'msgType').toLowerCase();
  if (msgType === 'cancel') {
    return { ...base, is_cancelled: true };
  }

  const effective = extractXmlTag(capXml, 'effective') || null;
  const onset = extractXmlTag(capXml, 'onset') || null;
  const expires = extractXmlTag(capXml, 'expires') || null;
  if (expires) {
    const expMs = Date.parse(expires);
    if (Number.isFinite(expMs) && expMs <= nowMs) {
      return { ...base, expires, is_expired: true };
    }
  }

  const capHeadline = extractXmlTag(capXml, 'headline');
  const capDescription = extractXmlTag(capXml, 'description');
  const capWeb = extractXmlTag(capXml, 'web');
  const areaDescs = extractAllXmlTags(capXml, 'areaDesc');
  const polygons = extractAllXmlTags(capXml, 'polygon');

  let polygonHit = false;
  for (const polyStr of polygons) {
    const parsedPoly = parseCapPolygon(polyStr);
    if (polygonsIntersectPalembang(parsedPoly)) {
      polygonHit = true;
      break;
    }
  }

  const areaText = areaDescs.join(', ');
  const areaTextHit = areaText.toLowerCase().includes('palembang');
  const affectsPalembang = polygons.length > 0 ? (polygonHit || areaTextHit) : fallbackAffects;

  return {
    ...base,
    title: capHeadline || base.title,
    description: capDescription || base.description,
    link: capWeb || base.link,
    detail_xml_url: detailUrl || base.link,
    effective,
    onset,
    expires,
    areaDesc: areaText,
    affects_palembang: affectsPalembang,
    area_match_method: polygons.length > 0 ? 'cap_polygon' : 'cap_area_text'
  };
}

async function enrichAlertWithCapDetail(item, detailXmlMap = null, nowMs = Date.now()) {
  const detailUrl = item.link?.endsWith('.xml')
    ? item.link
    : item.link?.replace(/\/?$/, '_alert.xml');

  if (detailXmlMap && (detailXmlMap[item.link] || detailXmlMap[detailUrl])) {
    return parseCapDetailXml(item, detailXmlMap[item.link] || detailXmlMap[detailUrl], detailUrl, nowMs);
  }

  if (!item.link || !item.link.includes('bmkg.go.id')) {
    return parseCapDetailXml(item, '', detailUrl, nowMs);
  }

  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 5000);
    const res = await fetch(detailUrl, {
      signal: ctrl.signal,
      headers: BMKG_HEADERS,
      cf: { cacheTtl: 600, cacheEverything: true }
    });
    clearTimeout(timer);
    if (!res.ok) return parseCapDetailXml(item, '', detailUrl, nowMs);
    const capXml = await res.text();
    return parseCapDetailXml(item, capXml, detailUrl, nowMs);
  } catch {
    return parseCapDetailXml(item, '', detailUrl, nowMs);
  }
}

export async function buildAlertsPayloadFromRss(rssXml, detailXmlMap = null, sourceLabel = 'BMKG CAP Nowcast', nowMs = Date.now()) {
  const rawAlerts = parseSumselAlerts(rssXml);
  // Proses semua item Sumsel tanpa dipotong; buang hanya yang sudah expires atau cancel
  const enriched = await Promise.all(
    rawAlerts.map((item) => enrichAlertWithCapDetail(item, detailXmlMap, nowMs))
  );
  const activeAlerts = enriched
    .filter((a) => !a.is_expired && !a.is_cancelled)
    .sort((a, b) => Number(b.affects_palembang) - Number(a.affects_palembang));

  const fetchedAtIso = new Date(nowMs).toISOString();
  return {
    ok: true,
    status: activeAlerts.length > 0 ? 'ok' : 'empty',
    is_stale: false,
    source: sourceLabel,
    source_url: BMKG_SOURCE_URL,
    region: 'Sumatera Selatan / Kota Palembang',
    fetched_at: fetchedAtIso,
    active_count: activeAlerts.length,
    palembang_affected_count: activeAlerts.filter((a) => a.affects_palembang).length,
    alerts: activeAlerts
  };
}

export function evaluateCachedAlertsSnapshot(row, nowMs = Date.now()) {
  if (!row?.payload) return null;
  const fetchedAt = row.fetched_at || row.payload.fetched_at || null;
  const fetchedMs = fetchedAt ? Date.parse(fetchedAt) : NaN;
  const ageMs = Number.isFinite(fetchedMs) ? Math.max(0, nowMs - fetchedMs) : Infinity;
  const isStale = !Number.isFinite(ageMs) || ageMs > STALE_THRESHOLD_MS;

  const alerts = (row.payload.alerts || []).filter((a) => {
    if (a.is_cancelled) return false;
    if (!a.expires) return true;
    const expMs = Date.parse(a.expires);
    return !Number.isFinite(expMs) || expMs > nowMs;
  });

  const status = alerts.length > 0 ? 'ok' : (isStale ? 'stale' : 'empty');
  return {
    ...row.payload,
    ok: true,
    status,
    is_stale: isStale,
    source_url: row.payload.source_url || BMKG_SOURCE_URL,
    fetched_at: fetchedAt,
    active_count: alerts.length,
    palembang_affected_count: alerts.filter((a) => a.affects_palembang).length,
    alerts
  };
}

export async function onRequest(context) {
  const { request, env } = context;

  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }

  const cache = caches.default;
  const freshCacheKey = new Request('https://bmkg-edge-cache.internal/v3/alerts-id', { method: 'GET' });

  // POST /api/bmkg -> Sinkronisasi snapshot BMKG dari GitHub Actions (non-Cloudflare IP)
  if (request.method === 'POST') {
    const cronSecret = env?.CRON_SECRET;
    const authHeader = request.headers.get('Authorization') || '';
    if (!cronSecret || authHeader !== `Bearer ${cronSecret}`) {
      return new Response(JSON.stringify({ ok: false, error: 'Unauthorized' }), {
        status: 401,
        headers: CORS_HEADERS
      });
    }

    try {
      const body = await request.json();
      const rssXml = String(body?.rssXml || '');
      const detailXmlMap = body?.detailXmlMap && typeof body.detailXmlMap === 'object' ? body.detailXmlMap : {};
      if (!rssXml.includes('<rss')) {
        return new Response(JSON.stringify({ ok: false, error: 'rssXml tidak valid' }), {
          status: 400,
          headers: CORS_HEADERS
        });
      }

      const payload = await buildAlertsPayloadFromRss(rssXml, detailXmlMap, 'BMKG CAP Nowcast (Synced)');
      const nowIso = new Date().toISOString();

      await supabaseRest(env, 'bmkg_alert_cache', {
        method: 'POST',
        prefer: 'resolution=merge-duplicates',
        body: {
          id: 'sumsel_alerts',
          payload,
          fetched_at: nowIso,
          updated_at: nowIso
        }
      });

      // Segarkan edge cache PoP ini juga
      const cachedResp = new Response(JSON.stringify(payload), {
        status: 200,
        headers: {
          ...CORS_HEADERS,
          'Cache-Control': 'public, max-age=120, s-maxage=120',
          'X-BMKG-Cache': 'SYNC-REFRESHED'
        }
      });
      context.waitUntil(cache.put(freshCacheKey, cachedResp.clone()));

      return new Response(
        JSON.stringify({
          ok: true,
          synced: true,
          active_count: payload.active_count,
          palembang_affected_count: payload.palembang_affected_count,
          fetched_at: nowIso
        }),
        { status: 200, headers: CORS_HEADERS }
      );
    } catch (err) {
      return new Response(
        JSON.stringify({ ok: false, error: err?.message || 'Gagal menyimpan cache BMKG' }),
        { status: 500, headers: CORS_HEADERS }
      );
    }
  }

  // GET /api/bmkg
  const url = new URL(request.url);
  const type = url.searchParams.get('type') === 'forecast' ? 'forecast' : 'alerts';

  if (type === 'alerts') {
    const edgeCached = await cache.match(freshCacheKey);
    if (edgeCached) return edgeCached;

    // 1. Utamakan snapshot BMKG dari Supabase (hasil sinkronisasi GitHub Actions setiap 15 menit)
    let staleFallbackPayload = null;
    try {
      const rows = await supabaseRest(env, 'bmkg_alert_cache?id=eq.sumsel_alerts&select=payload,fetched_at');
      const row = rows?.[0];
      const evaluated = evaluateCachedAlertsSnapshot(row, Date.now());
      if (evaluated) {
        if (!evaluated.is_stale) {
          const resp = new Response(JSON.stringify(evaluated), {
            status: 200,
            headers: {
              ...CORS_HEADERS,
              'Cache-Control': 'public, max-age=60, s-maxage=60',
              'X-BMKG-Cache': 'SUPABASE-SYNC'
            }
          });
          context.waitUntil(cache.put(freshCacheKey, resp.clone()));
          return resp;
        }
        // Snapshot sudah > 25 menit: simpan sebagai fallback stale bila fetch langsung BMKG gagal (429)
        staleFallbackPayload = evaluated;
      }
    } catch {
      // Lanjut fallback ke fetch langsung bila tabel belum dibuat atau sementara gagal
    }

    // 2. Fallback fetch langsung ke BMKG saat cache belum ada atau sudah stale (> 25 menit)
    try {
      const res = await fetch(BMKG_SOURCE_URL, {
        headers: BMKG_HEADERS,
        cf: { cacheTtl: 120, cacheEverything: true }
      });
      if (!res.ok) throw new Error(`BMKG CAP HTTP ${res.status}`);
      const xml = await res.text();
      const payload = await buildAlertsPayloadFromRss(xml, null, 'BMKG CAP Nowcast');

      const response = new Response(JSON.stringify(payload), {
        status: 200,
        headers: {
          ...CORS_HEADERS,
          'Cache-Control': 'public, max-age=120, s-maxage=120',
          'X-BMKG-Cache': 'DIRECT-MISS'
        }
      });
      context.waitUntil(cache.put(freshCacheKey, response.clone()));
      return response;
    } catch (err) {
      if (staleFallbackPayload) {
        const staleResp = new Response(JSON.stringify(staleFallbackPayload), {
          status: 200,
          headers: {
            ...CORS_HEADERS,
            'Cache-Control': 'public, max-age=60, s-maxage=60',
            'X-BMKG-Cache': 'SUPABASE-STALE'
          }
        });
        context.waitUntil(cache.put(freshCacheKey, staleResp.clone()));
        return staleResp;
      }
      const errResponse = new Response(
        JSON.stringify({
          ok: false,
          status: 'error',
          is_stale: false,
          source: 'BMKG Proxy',
          source_url: BMKG_SOURCE_URL,
          fetched_at: null,
          error: err.message || 'Gagal mengambil data BMKG',
          alerts: []
        }),
        {
          status: 200,
          headers: {
            ...CORS_HEADERS,
            'Cache-Control': 'public, max-age=60, s-maxage=60',
            'X-BMKG-Cache': 'ERROR-COOLDOWN'
          }
        }
      );
      context.waitUntil(cache.put(freshCacheKey, errResponse.clone()));
      return errResponse;
    }
  }

}
