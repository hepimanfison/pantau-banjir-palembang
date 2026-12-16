import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createBackend, ENV, photoFile } from './helpers/mockBackend.js';
import { getReportTrustLabel } from '../src/lib/geo.js';

let b; let n = 0; let bu = 0;
const ts = () => `ts-tp-${++n}`;
const BOS = 500; const ORANG = 999;
const post = async (p, body, extra = {}) => {
  const res = await b.call(p, { method: 'POST', body: JSON.stringify(body), ...extra });
  return { status: res.status, json: await res.json().catch(() => null) };
};
const panel = (body, jwt = 'admin-jwt') => post('/api/admin-moderation', body, { headers: { Authorization: `Bearer ${jwt}` } });
const statusPanel = async () =>
  (await (await b.call('/api/admin-moderation', { headers: { Authorization: 'Bearer admin-jwt' } })).json()).telegram;
const bot = (u, secret = 'wh') =>
  b.call('/api/telegram-webhook', { method: 'POST', headers: { 'X-Telegram-Bot-Api-Secret-Token': secret }, body: JSON.stringify(u) });
const start = (kode, dari = BOS, chat = dari) =>
  bot({ message: { chat: { id: chat }, from: { id: dari, first_name: 'Bos' }, text: `/start ${kode}` } });
const ketuk = (data, dari = BOS, chat = dari, pesan = { photo: [{}], caption: 'isi' }) =>
  bot({ callback_query: { id: 'q', data, from: { id: dari, first_name: 'X' }, message: { message_id: ++bu, chat: { id: chat }, ...pesan } } });
const lapor = (device, x = {}) => post('/api/reports', {
  action: 'create', device_token: device, turnstile_token: ts(), location_name: 'Jl. Uji',
  latitude: -2.9472, longitude: 104.7526, depth_category: 'lutut', ...x
});
const laporFoto = async (device = 'perangkat-foto') => {
  const isi = { device_token: device, turnstile_token: ts(), file: photoFile() };
  const up = await (await b.call('/api/upload-photo', { method: 'POST', body: { get: (k) => isi[k] } })).json();
  return (await lapor(device, { turnstile_token: '', photo_file_name: up.fileName, report_ticket: up.reportTicket })).json.data;
};
const hubungkan = async () => {
  const { json } = await panel({ action: 'telegram_link' });
  const kode = new URL(json.url).searchParams.get('start');
  await start(kode);
  return kode;
};
const row = (id) => b.db.flood_reports.find((r) => r.id === id);
const metode = (m) => b.log.metode.filter(([x]) => x === m).map(([, p]) => p);

beforeEach(() => {
  b = createBackend();
  vi.stubGlobal('fetch', b.fetchMock);
  vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe('Menghubungkan Telegram pengelola', () => {
  it('hanya admin yang bisa membuat tautan, dan kodenya tidak disimpan polos', async () => {
    expect((await panel({ action: 'telegram_link' }, 'user-jwt')).status).toBe(403);
    const { json } = await panel({ action: 'telegram_link' });
    const kode = new URL(json.url).searchParams.get('start');
    expect(kode.length).toBeLessThanOrEqual(64);
    expect(JSON.stringify(b.db.admin_telegram_links)).not.toContain(kode.slice(4));
    expect(await statusPanel()).toEqual({ terhubung: false, nama: null });
    await start(kode);
    expect(await statusPanel()).toEqual({ terhubung: true, nama: 'Bos' });
  });
  it('kode bekas, palsu, kedaluwarsa, atau dari grup ditolak', async () => {
    const kode = await hubungkan();
    await start(kode, ORANG);
    await start(`adm_${'a'.repeat(48)}`, ORANG);
    expect(b.db.admin_telegram_links.map((r) => r.chat_id)).toEqual([BOS]);
    const baru = new URL((await panel({ action: 'telegram_link' })).json.url).searchParams.get('start');
    await start(baru, ORANG, -100);
    vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + 11 * 60000 });
    await start(baru, ORANG);
    expect(b.db.admin_telegram_links.map((r) => r.chat_id)).toEqual([BOS]);
  });
  it('setelah diputus dari panel, pesan berhenti dan tombol lama ditolak', async () => {
    await hubungkan();
    const r = await laporFoto();
    await panel({ action: 'telegram_unlink' });
    await ketuk(`adm:verify:${r.id}`);
    expect(row(r.id).is_verified).toBe(false);
    await laporFoto('perangkat-lain');
    expect(metode('sendPhoto')).toHaveLength(1);
  });
});

describe('Meninjau foto dari Telegram', () => {
  it('laporan langsung tampil, foto dikirim ke pengelola dan belum publik', async () => {
    await hubungkan();
    const r = await laporFoto();
    expect(row(r.id)).toMatchObject({ status: 'active', photo_url: '', is_verified: false });
    const [p] = metode('sendPhoto');
    expect(p.chat_id).toBe(BOS);
    expect(p.caption).toContain('dekat titik rawan Jl. Angkatan 66');
    const semua = p.reply_markup.inline_keyboard.flat();
    expect(semua.map((x) => x.callback_data.split(':')[1])).toEqual(['verify', 'tahan', 'hide']);
    semua.forEach((x) => expect(x.callback_data.length).toBeLessThanOrEqual(64));
  });
  it('satu ketukan menampilkan foto, bisa ditarik lagi, dan tercatat atas nama pengelola', async () => {
    await hubungkan();
    const r = await laporFoto();
    await ketuk(`adm:verify:${r.id}`);
    expect(row(r.id).photo_url).toContain('report-photos');
    const edit = metode('editMessageCaption').at(-1);
    expect(edit.caption).toMatch(/^isi[\s\S]*Foto ditampilkan, \d\d\.\d\d WIB$/);
    expect(edit.reply_markup.inline_keyboard[0][0].callback_data).toBe(`adm:unverify:${r.id}`);
    await ketuk(`adm:unverify:${r.id}`);
    expect(row(r.id)).toMatchObject({ photo_url: '', is_verified: false });
    expect(b.db.admin_audit_logs.map((l) => [l.actor_id, l.action])).toEqual([
      ['adm', 'report_verify_telegram'], ['adm', 'report_unverify_telegram']
    ]);
  });
  it('tahan tidak mengubah laporan; sembunyikan bisa dibatalkan', async () => {
    await hubungkan();
    const r = await laporFoto();
    await ketuk(`adm:tahan:${r.id}`);
    expect(row(r.id)).toMatchObject({ status: 'active', photo_url: '' });
    await ketuk(`adm:hide:${r.id}`);
    expect(row(r.id).status).toBe('hidden');
    await ketuk(`adm:unhide:${r.id}`);
    expect(row(r.id).status).toBe('active');
  });
  it('orang lain, grup, aksi asing, dan rahasia webhook salah tidak bisa memoderasi', async () => {
    await hubungkan();
    const r = await laporFoto();
    await ketuk(`adm:verify:${r.id}`, ORANG);
    expect(metode('answerCallbackQuery').at(-1).text).toContain('tidak terhubung');
    await ketuk(`adm:tahan:${r.id}`, ORANG);
    expect(metode('answerCallbackQuery').at(-1).text).toContain('tidak terhubung');
    await ketuk(`adm:verify:${r.id}`, ORANG, BOS);
    await ketuk(`adm:verify:${r.id}`, BOS, -100);
    await ketuk(`adm:delete:${r.id}`);
    const res = await bot({ callback_query: { id: 'q', data: `adm:verify:${r.id}`, from: { id: BOS }, message: { chat: { id: BOS } } } }, 'salah');
    expect(res.status).toBe(401);
    expect(row(r.id)).toMatchObject({ is_verified: false, status: 'active' });
    expect(b.db.admin_audit_logs).toHaveLength(0);
  });
  it('foto ditolak Telegram: tetap dikirim sebagai teks; Telegram mati: laporan tetap masuk', async () => {
    await hubungkan();
    b.state.telegramOk = (p, m) => m !== 'sendPhoto';
    await laporFoto();
    expect(metode('sendMessage').at(-1).text).toContain('Foto gagal dimuat');
    b.state.telegramOk = () => false;
    expect((await laporFoto('perangkat-dua')).id).toBeTruthy();
  });
  it('tanpa pengelola terhubung dan laporan tanpa foto: tidak ada pesan', async () => {
    await laporFoto();
    await hubungkan();
    await lapor('perangkat-polos');
    expect(metode('sendPhoto')).toHaveLength(0);
  });
});

it('aduan pertama dikirim ke pengelola, aduan berikutnya tidak', async () => {
  await hubungkan();
  const r = (await lapor('perangkat-1')).json.data;
  const adu = (d) => post('/api/reports', { action: 'flag', device_token: d, turnstile_token: ts(), report_id: r.id, reason: 'Keliru' });
  const awal = metode('sendMessage').length;
  await adu('pengadu-satu'); await adu('pengadu-dua');
  const baru = metode('sendMessage').slice(awal);
  expect(baru).toHaveLength(1);
  expect(baru[0].text).toContain('Keliru');
});

describe('Label dukungan otomatis', () => {
  const suara = (d, id) => post('/api/reports', { action: 'vote', device_token: d, turnstile_token: ts(), report_id: id, vote: 'still' });
  it('naik hanya oleh perangkat dan jaringan berbeda', async () => {
    const a = (await lapor('perangkat-a')).json.data;
    await lapor('perangkat-a2');
    await suara('perangkat-a3', a.id);
    expect(row(a.id).pendukung).toBe(0);
    b.state.ip('203.0.113.2');
    expect((await lapor('perangkat-b')).json.data.pendukung).toBe(1);
    expect(row(a.id).pendukung).toBe(1);
    await suara('perangkat-b2', a.id);
    expect(row(a.id).pendukung).toBe(1);
    b.state.ip('203.0.113.3');
    expect((await suara('perangkat-c', a.id)).json.data.pendukung).toBe(2);
  });
  it('laporan yang jauh tidak dihitung', async () => {
    const a = (await lapor('perangkat-a')).json.data;
    b.state.ip('203.0.113.2');
    await lapor('perangkat-b', { latitude: -2.9572 });
    expect(row(a.id).pendukung).toBe(0);
  });
  it('label otomatis berbeda dari label tinjauan pengelola', () => {
    const l = (x) => getReportTrustLabel(x).label;
    expect([l({ pendukung: 0 }), l({ pendukung: 1 }), l({ pendukung: 2 }), l({ pendukung: 5, is_verified: true })])
      .toEqual(['Belum diverifikasi', 'Didukung 1 warga lain', 'Beberapa warga melaporkan', 'Ditinjau pengelola']);
  });
  it('data penghubung dan penanda pelapor tidak ikut ke publik', async () => {
    const { json } = await lapor('perangkat-a');
    expect(json.data).not.toHaveProperty('reporter_hash');
    expect(json.data).not.toHaveProperty('ip_hash');
    expect(ENV.TELEGRAM_BOT_TOKEN).toBeTruthy();
  });
});
