/**
 * Cloudflare Pages Function: Proxy & Edge Cache untuk Data Terbuka BMKG
 * - GET /api/bmkg?type=alerts              -> Peringatan Dini Cuaca (CAP RSS) wilayah Sumatera Selatan / Palembang
 * - GET /api/bmkg?type=forecast&adm4=...   -> Prakiraan cuaca 3 hari tingkat kelurahan (default Palembang 16.71.01.1001)
 *
 * Memanfaatkan Cloudflare Edge Cache (caches.default) agar tidak melanggar rate limit BMKG (60 req/menit/IP)
 * sekaligus mengatasi kendala CORS di browser.
 */

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Content-Type': 'application/json; charset=utf-8'
};

function extractXmlTag(xml, tag) {
  const re = new RegExp(`<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`, 'i');
  const m = xml.match(re);
  if (!m) return '';
  return m[1].replace(/<!\[CDATA\[|\]\]>/g, '').trim();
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

export async function onRequest(context) {
  const { request } = context;

  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }

  const url = new URL(request.url);
  const type = url.searchParams.get('type') || 'alerts';
  const adm4 = url.searchParams.get('adm4') || '16.71.01.1001';

  const cache = caches.default;
  const cacheKey = new Request(url.toString(), { method: 'GET' });
  const cached = await cache.match(cacheKey);
  if (cached) {
    return cached;
  }

  try {
    let payload;
    let ttlSeconds = 300; // 5 menit default

    if (type === 'forecast') {
      ttlSeconds = 600; // 10 menit untuk prakiraan kelurahan
      const target = `https://www.bmkg.go.id/publik/cuaca/${encodeURIComponent(adm4)}`;
      const res = await fetch(target, {
        headers: { 'User-Agent': 'PantauBanjirPalembang/2.0 (CloudflarePages)' }
      });
      if (!res.ok) throw new Error(`BMKG forecast HTTP ${res.status}`);
      const data = await res.json();
      payload = {
        ok: true,
        source: 'BMKG Open Data',
        adm4,
        fetched_at: new Date().toISOString(),
        data
      };
    } else {
      const target = 'https://www.bmkg.go.id/alerts/nowcast/id';
      const res = await fetch(target, {
        headers: { 'User-Agent': 'PantauBanjirPalembang/2.0 (CloudflarePages)' }
      });
      if (!res.ok) throw new Error(`BMKG CAP HTTP ${res.status}`);
      const xml = await res.text();
      const alerts = parseSumselAlerts(xml);
      payload = {
        ok: true,
        source: 'BMKG CAP Nowcast',
        region: 'Sumatera Selatan / Kota Palembang',
        fetched_at: new Date().toISOString(),
        active_count: alerts.length,
        alerts
      };
    }

    const response = new Response(JSON.stringify(payload), {
      status: 200,
      headers: {
        ...CORS_HEADERS,
        'Cache-Control': `public, max-age=${ttlSeconds}, s-maxage=${ttlSeconds}`
      }
    });

    context.waitUntil(cache.put(cacheKey, response.clone()));
    return response;
  } catch (err) {
    return new Response(
      JSON.stringify({
        ok: false,
        source: 'BMKG Proxy',
        error: err.message || 'Gagal mengambil data BMKG',
        alerts: []
      }),
      {
        status: 200,
        headers: {
          ...CORS_HEADERS,
          'Cache-Control': 'public, max-age=60'
        }
      }
    );
  }
}
