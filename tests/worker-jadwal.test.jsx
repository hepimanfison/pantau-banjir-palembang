// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest';
import { jalankan, tautanSumsel } from '../worker-jadwal/src/index.js';

const item = (judul, link) => `<item><title>${judul}</title><link>${link}</link></item>`;
const D = 'https://www.bmkg.go.id/alerts/nowcast/id/CSS1_alert.xml';
const RSS = `<rss><channel>${item('Hujan di Sumatera Selatan', D)}${item('Hujan di Jawa Barat', 'https://www.bmkg.go.id/alerts/nowcast/id/CJB_alert.xml')}</channel></rss>`;

function pasang(bmkg, { dispatch = 200 } = {}) {
  const panggilan = [];
  vi.stubGlobal('fetch', vi.fn(async (url, init = {}) => {
    panggilan.push({ url: String(url), init });
    if (String(url).endsWith('/api/bmkg')) return new Response('{"ok":true}');
    if (String(url).endsWith('/api/telegram-dispatch')) return new Response('{}', { status: dispatch });
    return bmkg(String(url), panggilan.length);
  }));
  vi.spyOn(console, 'log').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  vi.spyOn(console, 'error').mockImplementation(() => {});
  return panggilan;
}
const ke = (p, akhir) => p.filter((x) => x.url.endsWith(akhir));
const env = { CRON_SECRET: 'rahasia-tes' };

afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe('Worker penjadwal', () => {
  it('mengirim RSS + detail Sumsel saja, lalu memicu notifikasi dengan otorisasi', async () => {
    const p = pasang((u) => new Response(u === D ? '<alert/>' : RSS));
    await jalankan(env, [0, 0]);
    const kirim = ke(p, '/api/bmkg')[0];
    expect(kirim.init.headers.Authorization).toBe('Bearer rahasia-tes');
    expect(JSON.parse(kirim.init.body)).toEqual({ rssXml: RSS, detailXmlMap: { [D]: '<alert/>' } });
    expect(ke(p, '/api/telegram-dispatch')).toHaveLength(1);
    expect(p.filter((x) => x.url.includes('CJB'))).toHaveLength(0);
    for (const x of p.filter((y) => y.url.includes('bmkg.go.id'))) expect(x.init.headers.Authorization).toBeUndefined();
  });

  it('mencoba ulang saat BMKG membalas 429', async () => {
    const p = pasang((u, n) => (n === 1 ? new Response('', { status: 429 }) : new Response(u === D ? '<alert/>' : RSS)));
    await jalankan(env, [0, 0]);
    expect(ke(p, '/api/bmkg')).toHaveLength(1);
  });

  it('BMKG mati total: notifikasi laporan warga tetap jalan dan kegagalan tercatat', async () => {
    const p = pasang(() => new Response('', { status: 429 }));
    await expect(jalankan(env, [0, 0])).rejects.toThrow('BMKG HTTP 429');
    expect(ke(p, '/api/bmkg')).toHaveLength(0);
    expect(ke(p, '/api/telegram-dispatch')).toHaveLength(1);
  });

  it('notifikasi gagal tidak diulang (mencegah pesan ganda)', async () => {
    const p = pasang((u) => new Response(u === D ? '<alert/>' : RSS), { dispatch: 500 });
    await expect(jalankan(env, [0, 0])).rejects.toThrow('/api/telegram-dispatch HTTP 500');
    expect(ke(p, '/api/telegram-dispatch')).toHaveLength(1);
  });

  it('tanpa CRON_SECRET berhenti sebelum menghubungi siapa pun', async () => {
    const p = pasang(() => new Response(RSS));
    await expect(jalankan({}, [])).rejects.toThrow('CRON_SECRET');
    expect(p).toHaveLength(0);
  });

  it('mengabaikan tautan di luar bmkg.go.id', () => {
    const x = ['https://jahat.test/bmkg.go.id', 'https://bmkg.go.id.jahat.test/a', 'http://www.bmkg.go.id/a', 'bukan-url'];
    expect(tautanSumsel(x.map((l) => item('Palembang', l)).join(''))).toEqual([]);
    expect(tautanSumsel(item('Palembang', 'https://www.bmkg.go.id/x/'))[0].detailUrl).toBe('https://www.bmkg.go.id/x_alert.xml');
  });
});
