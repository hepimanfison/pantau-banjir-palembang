/**
 * Cloudflare Pages Function: Proxy & Edge Cache untuk Data Terbuka BMKG
 * - GET /api/bmkg?type=alerts              -> Peringatan Dini Cuaca (CAP RSS + detail CAP XML) wilayah Sumatera Selatan / Kota Palembang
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

// Poligon kasar batas administrasi Kota Palembang [lat, lng] untuk cek irisan CAP polygon (CAP memakai urutan lat,lon)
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
  [-2.9761, 104.7754], // Pusat Palembang / Ampera
  [-2.9480, 104.7320], // Simpang Polda / Km 5
  [-2.9150, 104.7100], // Alang-Alang Lebar / Sukarami
  [-2.9580, 104.8250], // Kalidoni / Pusri
  [-3.0250, 104.7900], // Plaju / Jakabaring
  [-3.0150, 104.7250], // Kertapati
  [-2.9900, 104.6850]  // Gandus
];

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
      // CAP format: lat,lon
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
  // 1. Cek apakah titik sampel Palembang berada di dalam poligon CAP
  for (const pt of PALEMBANG_SAMPLE_POINTS) {
    if (pointInPolygon(pt, capPolygon)) return true;
  }
  // 2. Cek apakah ada vertex poligon CAP di dalam batas Palembang
  for (const pt of capPolygon) {
    if (pointInPolygon(pt, PALEMBANG_BOUNDARY_POLY)) return true;
  }
  // 3. Cek apakah ada sisi poligon yang berpotongan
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

async function enrichAlertWithCapDetail(item) {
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

  if (!item.link || !item.link.includes('bmkg.go.id')) {
    return base;
  }

  // Detail CAP XML dari BMKG biasanya berakhiran .xml atau bisa diambil dari link item
  const detailUrl = item.link.endsWith('.xml')
    ? item.link
    : item.link.replace(/\/?$/, '_alert.xml');

  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 5000);
    const res = await fetch(detailUrl, {
      signal: ctrl.signal,
      headers: { 'User-Agent': 'PantauBanjirPalembang/2.10 (CloudflarePages)' }
    });
    clearTimeout(timer);

    if (!res.ok) return base;
    const capXml = await res.text();
    if (!capXml.includes('<alert')) return base;

    const msgType = extractXmlTag(capXml, 'msgType').toLowerCase();
    if (msgType === 'cancel') {
      return { ...base, is_cancelled: true };
    }

    const effective = extractXmlTag(capXml, 'effective') || null;
    const onset = extractXmlTag(capXml, 'onset') || null;
    const expires = extractXmlTag(capXml, 'expires') || null;
    if (expires) {
      const expMs = Date.parse(expires);
      if (Number.isFinite(expMs) && expMs <= Date.now()) {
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
      detail_xml_url: detailUrl,
      effective,
      onset,
      expires,
      areaDesc: areaText,
      affects_palembang: affectsPalembang,
      area_match_method: polygons.length > 0 ? 'cap_polygon' : 'cap_area_text'
    };
  } catch {
    return base;
  }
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
        headers: { 'User-Agent': 'PantauBanjirPalembang/2.10 (CloudflarePages)' }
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
        headers: { 'User-Agent': 'PantauBanjirPalembang/2.10 (CloudflarePages)' }
      });
      if (!res.ok) throw new Error(`BMKG CAP HTTP ${res.status}`);
      const xml = await res.text();
      const rawAlerts = parseSumselAlerts(xml);
      const enriched = await Promise.all(rawAlerts.slice(0, 5).map(enrichAlertWithCapDetail));
      const activeAlerts = enriched
        .filter((a) => !a.is_expired && !a.is_cancelled)
        .sort((a, b) => Number(b.affects_palembang) - Number(a.affects_palembang));

      payload = {
        ok: true,
        source: 'BMKG CAP Nowcast',
        region: 'Sumatera Selatan / Kota Palembang',
        fetched_at: new Date().toISOString(),
        active_count: activeAlerts.length,
        palembang_affected_count: activeAlerts.filter((a) => a.affects_palembang).length,
        alerts: activeAlerts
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
