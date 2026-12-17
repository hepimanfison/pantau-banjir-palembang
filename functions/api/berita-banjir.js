import { periksaBerita } from '../../src/lib/berita.js';

/**
 * POST /api/berita-banjir — dipanggil Worker penjadwal tiap 15 menit.
 * Otorisasi: Bearer <CRON_SECRET>. Butuh GEMINI_API_KEY untuk membaca berita.
 */
async function rest(env, path, { method = 'GET', body, prefer } = {}) {
  const key = env.SUPABASE_SERVICE_ROLE_KEY;
  const res = await fetch(`${env.SUPABASE_URL || env.VITE_SUPABASE_URL}/rest/v1/${path}`, {
    method,
    headers: {
      apikey: key,
      'Content-Type': 'application/json',
      // Kunci sb_secret_... hanya dikirim lewat header apikey
      ...(key.startsWith('sb_secret_') ? {} : { Authorization: `Bearer ${key}` }),
      ...(prefer ? { Prefer: prefer } : {})
    },
    body: body ? JSON.stringify(body) : undefined
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`Supabase ${res.status}: ${text.slice(0, 200)}`);
  return text ? JSON.parse(text) : null;
}

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });

export async function onRequestPost({ request, env }) {
  if (!env?.CRON_SECRET || request.headers.get('Authorization') !== `Bearer ${env.CRON_SECRET}`) {
    return json({ ok: false, error: 'Tidak berwenang.' }, 401);
  }
  if (!env.SUPABASE_SERVICE_ROLE_KEY) return json({ ok: false, error: 'Database belum dikonfigurasi.' }, 503);
  try {
    return json({ ok: true, ...(await periksaBerita(env, rest)) });
  } catch (err) {
    console.error('Pemeriksaan berita gagal:', err?.message);
    return json({ ok: false, error: 'Pemeriksaan berita gagal.' }, 500);
  }
}
