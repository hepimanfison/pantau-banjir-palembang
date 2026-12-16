/**
 * Cloudflare Pages Function: Proxy aman untuk Google Places API (New)
 * Menyembunyikan GOOGLE_MAPS_API_KEY di Cloudflare Secrets (tidak terekspos ke browser).
 *
 * Endpoint:
 * - GET /api/places?action=autocomplete&q=...&session=...
 * - GET /api/places?action=details&placeId=...&session=...
 *
 * Menggunakan FieldMask Essentials (id,location,formattedAddress) agar tetap berada
 * di kuota gratis bulanan Google Maps Platform (10.000 request/bulan per SKU Essentials).
 */

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Content-Type': 'application/json; charset=utf-8'
};

const PALEMBANG_CENTER = { latitude: -2.9761, longitude: 104.7754 };
const PLACES_RATE_WINDOW_MS = 60 * 1000;
const PLACES_MAX_REQ_PER_MIN = 60;
const placesIpBuckets = new Map();

function checkPlacesRateLimit(ip) {
  const now = Date.now();
  const list = (placesIpBuckets.get(ip) || []).filter((ts) => now - ts < PLACES_RATE_WINDOW_MS);
  if (list.length >= PLACES_MAX_REQ_PER_MIN) {
    placesIpBuckets.set(ip, list);
    return false;
  }
  list.push(now);
  placesIpBuckets.set(ip, list);
  return true;
}

export async function onRequest(context) {
  const { request, env } = context;

  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }
  const clientIp = request.headers.get('CF-Connecting-IP') || 'unknown';
  if (!checkPlacesRateLimit(clientIp)) {
    return new Response(
      JSON.stringify({ ok: false, error: 'Terlalu banyak permintaan pencarian lokasi. Coba lagi sebentar lagi.' }),
      { status: 429, headers: CORS_HEADERS }
    );
  }

  const apiKey = env?.GOOGLE_MAPS_API_KEY;
  if (!apiKey) {
    return new Response(
      JSON.stringify({ ok: false, configured: false, error: 'GOOGLE_MAPS_API_KEY belum dipasang' }),
      { status: 200, headers: CORS_HEADERS }
    );
  }

  const url = new URL(request.url);
  const action = url.searchParams.get('action') || 'autocomplete';
  const sessionToken = url.searchParams.get('session') || '';

  try {
    if (action === 'details') {
      const placeId = (url.searchParams.get('placeId') || '').trim();
      if (!placeId) {
        return new Response(JSON.stringify({ ok: false, error: 'placeId kosong' }), {
          status: 400,
          headers: CORS_HEADERS
        });
      }

      const detailUrl = new URL(`https://places.googleapis.com/v1/places/${encodeURIComponent(placeId)}`);
      detailUrl.searchParams.set('languageCode', 'id');
      if (sessionToken) detailUrl.searchParams.set('sessionToken', sessionToken);

      const res = await fetch(detailUrl.toString(), {
        headers: {
          'X-Goog-Api-Key': apiKey,
          // FieldMask Essentials saja (hindari displayName yang masuk tier Pro)
          'X-Goog-FieldMask': 'id,location,formattedAddress'
        }
      });

      const data = await res.json();
      if (!res.ok || !data?.location) {
        return new Response(
          JSON.stringify({
            ok: false,
            configured: true,
            error: data?.error?.message || `Google Places Details HTTP ${res.status}`
          }),
          { status: 200, headers: CORS_HEADERS }
        );
      }

      return new Response(
        JSON.stringify({
          ok: true,
          configured: true,
          placeId: data.id || placeId,
          lat: Number(Number(data.location.latitude).toFixed(6)),
          lng: Number(Number(data.location.longitude).toFixed(6)),
          address: data.formattedAddress || ''
        }),
        {
          status: 200,
          headers: { ...CORS_HEADERS, 'Cache-Control': 'public, max-age=3600' }
        }
      );
    }

    // Default: autocomplete
    const q = (url.searchParams.get('q') || '').trim();
    if (q.length < 2) {
      return new Response(JSON.stringify({ ok: true, configured: true, suggestions: [] }), {
        status: 200,
        headers: CORS_HEADERS
      });
    }

    const body = {
      input: q,
      languageCode: 'id',
      includedRegionCodes: ['id'],
      locationBias: {
        circle: {
          center: PALEMBANG_CENTER,
          radius: 30000.0
        }
      }
    };
    if (sessionToken) body.sessionToken = sessionToken;

    const res = await fetch('https://places.googleapis.com/v1/places:autocomplete', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Goog-Api-Key': apiKey
      },
      body: JSON.stringify(body)
    });

    const data = await res.json();
    if (!res.ok) {
      return new Response(
        JSON.stringify({
          ok: false,
          configured: true,
          error: data?.error?.message || `Google Places Autocomplete HTTP ${res.status}`,
          suggestions: []
        }),
        { status: 200, headers: CORS_HEADERS }
      );
    }

    const suggestions = (data.suggestions || [])
      .filter((s) => s?.placePrediction?.placeId)
      .slice(0, 6)
      .map((s) => {
        const p = s.placePrediction;
        const mainText = p.structuredFormat?.mainText?.text || p.text?.text || q;
        const secondaryText = p.structuredFormat?.secondaryText?.text || 'Kota Palembang';
        return {
          id: `gplaces-${p.placeId}`,
          placeId: p.placeId,
          name: mainText,
          sub: secondaryText,
          kind: 'Google'
        };
      });

    return new Response(
      JSON.stringify({ ok: true, configured: true, suggestions }),
      {
        status: 200,
        headers: { ...CORS_HEADERS, 'Cache-Control': 'public, max-age=60' }
      }
    );
  } catch (err) {
    return new Response(
      JSON.stringify({
        ok: false,
        configured: true,
        error: err?.message || 'Gagal menghubungi Google Places API',
        suggestions: []
      }),
      { status: 200, headers: CORS_HEADERS }
    );
  }
}
