import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createBackend } from './helpers/mockBackend.js';
import { nilaiHujan, titikRawanDalamRadius } from '../src/lib/potensiBanjir.js';

let b;
const jam = ['19', '20', '21', '22', '23', '00', '01'].map((j, i) => `2026-12-${i < 5 ? 16 : 17}T${j}:00`);
const gfs = (precipitation) => () => new Response(JSON.stringify({ hourly: { time: jam, precipitation } }));
const LEBAT = [0, 1, 1, 3, 4, 0, 0];
const cron = async () => (await b.call('/api/telegram-dispatch', { method: 'POST', body: '{}', headers: { Authorization: 'Bearer cron' } })).json();
const kirim = async (update) => {
  await b.call('/api/telegram-webhook', { method: 'POST', headers: { 'X-Telegram-Bot-Api-Secret-Token': 'wh' }, body: JSON.stringify(update) });
  return b.log.telegram.at(-1)?.text;
};
const chat = (text, id = 7) => kirim({ message: { chat: { id }, from: { first_name: 'Budi' }, text } });
const BMKG = [{ title: 'Hujan Lebat', description: 'Palembang', areaDesc: 'Kota Palembang', affects_palembang: true, expires: '2026-12-16T22:00:00+07:00', detail_xml_url: 'https://www.bmkg.go.id/x/CSS7_alert.xml' }];
// Seperti DEFAULT kolom di database
const lengkapi = () => b.db.telegram_subscriptions.forEach((s) => { s.bmkg_sent ??= []; s.last_potensi_at ??= null; });
const daftar = async (param = 'reg_-2961_104768_2_Rumah') => { const t = await chat(`/start ${param}`); lengkapi(); return t; };

beforeEach(() => {
  b = createBackend();
  b.state.gfs = gfs(LEBAT);
  b.state.gemini = () => new Response('{}', { status: 500 });
  vi.stubGlobal('fetch', b.fetchMock);
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-16T19:10:00+07:00') });
  vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe('Default: potensi banjir dalam radius, BMKG pilihan', () => {
  it('pendaftar baru mendapat potensi banjir, bukan BMKG', async () => {
    b.state.bmkg = BMKG;
    const balasan = await daftar();
    expect(b.db.telegram_subscriptions[0]).toMatchObject({ notify_bmkg: false, notify_model: true, notify_reports: true });
    expect(balasan).toMatch(/memuat \d+ titik rawan/);
    expect(balasan).toContain('/bmkg');
    expect(await cron()).toMatchObject({ sent: 1, potensi: true });
    const pesan = b.log.telegram.at(-1).text;
    expect(pesan).toContain('Potensi genangan dekat Rumah');
    expect(pesan).toContain('20.00–23.00 WIB (~8,0 mm');
    expect(pesan).toContain('Jl. Mayor Ruslan');
    expect(pesan).not.toContain('BMKG');
    expect((await cron()).sent).toBe(0);
    vi.setSystemTime(new Date('2026-12-17T07:15:00+07:00'));
    expect((await cron()).sent).toBe(1);
  });

  it('daftar lewat kirim lokasi + tombol radius memakai default yang sama', async () => {
    const from = { first_name: 'Budi' };
    await kirim({ message: { chat: { id: 7 }, from, location: { latitude: -2.961, longitude: 104.768 } } });
    const balasan = await kirim({ callback_query: { id: 'q', from, message: { chat: { id: 7 } }, data: 'rad_1' } });
    expect(b.db.telegram_subscriptions[0]).toMatchObject({ notify_bmkg: false, notify_model: true });
    expect(balasan).toContain('/bmkg');
  });

  it('/BMKG menyalakan, /bmkg lagi mematikan', async () => {
    b.state.gfs = gfs([0, 0, 0, 0, 0, 0, 0]);
    b.state.bmkg = BMKG;
    await daftar();
    expect((await cron()).sent).toBe(0);
    expect(await chat('/BMKG')).toContain('dinyalakan');
    expect((await cron()).sent).toBe(1);
    expect(b.log.telegram.at(-1).text).toContain('Peringatan Dini BMKG');
    expect(await chat('/daftar')).toContain('Peringatan BMKG: nyala');
    expect(await chat('/bmkg')).toContain('dimatikan');
    b.db.telegram_subscriptions[0].bmkg_sent = [];
    expect((await cron()).sent).toBe(0);
  });

  it('/bmkg tanpa lokasi meminta daftar dulu; saat dijeda mengingatkan /lanjut', async () => {
    expect(await chat('/bmkg')).toContain('Daftarkan lokasi dulu');
    await daftar();
    await chat('/jeda');
    expect(await chat('/bmkg')).toContain('/lanjut');
  });

  it('radius tanpa titik rawan: diberi tahu saat daftar, tidak dikirimi potensi', async () => {
    expect(await daftar('reg_-3100_104900_1_Kebun')).toContain('Belum ada titik rawan terdata');
    expect((await cron()).sent).toBe(0);
  });

  it('satu akun dengan dua lokasi menerima satu pesan potensi', async () => {
    await daftar(); await daftar('reg_-2979_104750_1_Kantor');
    expect((await cron()).sent).toBe(1);
    expect(b.log.telegram.at(-1).text).toContain('dekat Rumah, Kantor');
    expect((await cron()).sent).toBe(0);
  });

  it('prakiraan gagal diambil: tidak mengirim, dan /cek tidak bilang "belum terlihat"', async () => {
    await daftar();
    b.state.gfs = () => new Response('{}', { status: 429 });
    expect(await cron()).toMatchObject({ sent: 0, potensi: 'tidak dicek' });
    expect(await chat('/cek')).toContain('Potensi genangan: data prakiraan sedang tidak tersedia');
  });

  it('hitungan jendela 3 jam', () => {
    const n = (p) => nilaiHujan({ hourly: { time: jam, precipitation: p } });
    expect(n([50, 0, 0, 0, 0, 0, 0]).potensi).toBe(false); // jam yang sudah lewat
    expect(n([0, 2, 2, 2.9, 0, 0, 0]).potensi).toBe(false);
    expect(n([0, 0, 0, 0, 7, 0, 0])).toMatchObject({ potensi: true, jam: '20.00–23.00 WIB' });
    expect(n([0, null, null, null, null, null, null])).toBeNull();
    expect(titikRawanDalamRadius(-2.9580, 104.7420, 1)[0].id).toBe('hs-basuki-rahmat');
  });
});
