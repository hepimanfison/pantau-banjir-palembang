import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createBackend } from './helpers/mockBackend.js';
import { ringkasCuaca } from '../functions/api/telegram-webhook.js';

let b;
const METEO = { current: { interval: 900, precipitation: 0.5 }, hourly: { precipitation: [9, 1, 2, 0.5], precipitation_probability: [99, 60, 85, 40] } };
const res = (x, status = 200) => () => new Response(JSON.stringify(x), { status });
const tanya = async (text) => {
  await b.call('/api/telegram-webhook', {
    method: 'POST', headers: { 'X-Telegram-Bot-Api-Secret-Token': 'wh' },
    body: JSON.stringify({ message: { chat: { id: 7 }, from: { first_name: 'Budi' }, text } })
  });
  return b.log.telegram.at(-1);
};

beforeEach(() => {
  b = createBackend();
  b.state.cuaca = res(METEO);
  vi.stubGlobal('fetch', b.fetchMock);
  vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe('Jawaban bot soal hujan', () => {
  it('data cuaca dan pertanyaan sampai ke Gemini, tanpa koordinat warga', async () => {
    b.db.telegram_subscriptions.push({ id: 's', telegram_chat_id: 7, label: 'Rumah', latitude: -2.911, longitude: 104.711, radius_km: 2 });
    let url;
    b.state.cuaca = (u) => { url = u.href; return res(METEO)(); };
    const p = await tanya('Hujan gak di palembang sekarang?');
    expect(b.log.gemini[0]).toContain('sekarang hujan ringan (~2,0 mm/jam)');
    expect(b.log.gemini[0]).toContain('Hujan gak di palembang sekarang?');
    expect(url + b.log.gemini[0]).not.toMatch(/2\.911|104\.711|Rumah/);
    expect(p.text).toContain('Ringkasan.');
    expect(p.text).not.toContain('belum mendaftarkan lokasi');
    expect(p.link_preview_options.is_disabled).toBe(true);
  });

  it.each([
    ['error', res({}, 404)],
    ['jawaban kosong', res({ candidates: [{ finishReason: 'MAX_TOKENS', content: {} }] })],
    ['jawaban terpotong', res({ candidates: [{ finishReason: 'MAX_TOKENS', content: { parts: [{ text: 'Hujan se' }] } }] })]
  ])('Gemini %s: template tetap menjawab soal hujan dan mengajak daftar', async (_n, gemini) => {
    b.state.gemini = gemini;
    const { text } = await tanya('Hujan gak?');
    expect(text).toContain('Hujan di Palembang sekarang: hujan ringan (~2,0 mm/jam)');
    expect(text).toContain('3 jam ke depan: total ~3,5 mm, peluang hujan hingga 85%');
    expect(text).toContain('belum mendaftarkan lokasi');
    expect(text).not.toContain('Hujan se');
  });

  it('cuaca gagal diambil: dikatakan terus terang, bukan "tidak hujan"', async () => {
    b.state.cuaca = res({}, 429); b.state.gemini = res({}, 500);
    const { text } = await tanya('/cek');
    expect(text).toContain('sekarang: data sedang tidak tersedia');
    expect(text).not.toContain('tidak hujan');
  });

  it('ringkasan cuaca', () => {
    expect(ringkasCuaca({ current: { interval: 900, precipitation: 0 } })).toEqual({ sekarang: 'tidak hujan', nanti: 'belum tersedia' });
    expect(ringkasCuaca({ current: { interval: 900, precipitation: 3 } }).sekarang).toContain('hujan lebat (~12,0');
    expect(ringkasCuaca({})).toBeNull();
  });
});
