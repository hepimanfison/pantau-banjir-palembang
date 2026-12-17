/**
 * Worker penjadwal JingokBanyu (cron tiap 15 menit)
 * 1. Ambil RSS peringatan dini BMKG + detail CAP untuk Sumatera Selatan, kirim ke POST /api/bmkg.
 * 2. Panggil POST /api/telegram-dispatch (notifikasi + pembersihan data 7 hari).
 * 3. POST /api/berita-banjir (titik rawan dari berita media lokal).
 *
 * Langkah 2 tetap jalan walau BMKG gagal, supaya laporan warga tidak ikut tertahan.
 */

const SITE_URL = 'https://pantau-banjir-palembang.pages.dev';
const BMKG_RSS_URL = 'https://www.bmkg.go.id/alerts/nowcast/id';
const USER_AGENT = `Mozilla/5.0 (compatible; JingokBanyu/2.38; +${SITE_URL})`;
const RETRY_DELAYS_MS = [5000, 20000];
const TIMEOUT_MS = 15000;

const tunggu = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// 429 dan 5xx dicoba ulang; kesalahan lain langsung dilaporkan.
async function ambilBmkg(url, delays) {
  for (let i = 0; ; i += 1) {
    let pesan;
    let bolehUlang = true;
    try {
      const res = await fetch(url, {
        headers: { 'User-Agent': USER_AGENT, Accept: 'application/rss+xml, application/xml, text/xml, */*' },
        signal: AbortSignal.timeout(TIMEOUT_MS)
      });
      if (res.ok) return await res.text();
      pesan = `HTTP ${res.status}`;
      bolehUlang = res.status === 429 || res.status >= 500;
    } catch (err) {
      pesan = err?.name === 'TimeoutError' ? 'waktu habis' : 'gagal terhubung';
    }
    if (!bolehUlang || i >= delays.length) throw new Error(`BMKG ${pesan}`);
    await tunggu(delays[i]);
  }
}

export function tautanSumsel(rssXml) {
  const hasil = [];
  for (const item of rssXml.match(/<item>[\s\S]*?<\/item>/gi) || []) {
    if (!/sumatera selatan|palembang/i.test(item)) continue;
    const link = (item.match(/<link[^>]*>([\s\S]*?)<\/link>/i)?.[1] || '')
      .replace(/<!\[CDATA\[|\]\]>/g, '')
      .trim();
    let host;
    try {
      const url = new URL(link);
      host = url.protocol === 'https:' ? url.hostname : '';
    } catch {
      continue;
    }
    if (host !== 'bmkg.go.id' && !host.endsWith('.bmkg.go.id')) continue;
    hasil.push({ link, detailUrl: link.endsWith('.xml') ? link : `${link.replace(/\/$/, '')}_alert.xml` });
  }
  return hasil;
}

async function panggilSitus(path, secret, body) {
  const res = await fetch(`${SITE_URL}${path}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${secret}`, 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(60000)
  });
  const teks = await res.text();
  if (!res.ok) throw new Error(`${path} HTTP ${res.status}: ${teks.slice(0, 200)}`);
  return teks.slice(0, 300);
}

async function sinkronBmkg(secret, delays) {
  const rssXml = await ambilBmkg(BMKG_RSS_URL, delays);
  if (!rssXml.includes('<rss')) throw new Error('BMKG: isi RSS tidak dikenali');
  const detailXmlMap = {};
  for (const { link, detailUrl } of tautanSumsel(rssXml)) {
    // Detail yang gagal tidak membatalkan sinkronisasi: situs memakai teks RSS sebagai gantinya.
    try {
      detailXmlMap[link] = await ambilBmkg(detailUrl, delays.slice(0, 1));
    } catch (err) {
      console.warn('Detail CAP dilewati:', err.message);
    }
  }
  return panggilSitus('/api/bmkg', secret, { rssXml, detailXmlMap });
}

export async function jalankan(env, delays = RETRY_DELAYS_MS, { berita = false } = {}) {
  const secret = env?.CRON_SECRET;
  if (!secret) throw new Error('CRON_SECRET belum diisi di Settings Worker ini.');

  const gagal = [];
  try {
    console.log('BMKG:', await sinkronBmkg(secret, delays));
  } catch (err) {
    gagal.push(err.message);
    console.error('Sinkronisasi BMKG gagal:', err.message);
  }

  // Sengaja tanpa percobaan ulang, supaya warga tidak menerima pesan ganda.
  try {
    console.log('Telegram:', await panggilSitus('/api/telegram-dispatch', secret));
  } catch (err) {
    gagal.push(err.message);
    console.error('Notifikasi Telegram gagal:', err.message);
  }

  if (berita) {
    try {
      console.log('Berita:', await panggilSitus('/api/berita-banjir', secret));
    } catch (err) {
      gagal.push(err.message);
      console.error('Pemeriksaan berita gagal:', err.message);
    }
  }

  // Membuat jalannya jadwal tercatat gagal di Cloudflare > Worker > Cron Events
  if (gagal.length) throw new Error(gagal.join(' | '));
}

export default {
  async scheduled(_controller, env) {
    await jalankan(env, undefined, { berita: true });
  }
};
