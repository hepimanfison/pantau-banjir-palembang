import fs from 'node:fs';
import path from 'node:path';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { createBackend, ENV, photoFile } from './helpers/mockBackend.js';

let b;
let t = 0;
const ts = () => `ts-api-${++t}`;
const post = async (p, body, extra = {}) => {
  const res = await b.call(p, { method: 'POST', body: JSON.stringify(body), ...extra });
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch { /* respons teks */ }
  return { status: res.status, json };
};
const report = (device, x = {}) => ({
  action: 'create', device_token: device, turnstile_token: ts(), location_name: 'Jl Rahasia Warga',
  latitude: -2.97, longitude: 104.77, depth_category: 'betis', ...x
});
const uploadPhoto = async (device, token = ts()) => {
  const map = { device_token: device, turnstile_token: token, file: photoFile() };
  const res = await b.call('/api/upload-photo', { method: 'POST', body: { get: (k) => map[k] } });
  return { status: res.status, json: await res.json() };
};
const admin = (body, jwt = 'admin-jwt') =>
  post('/api/admin-moderation', body, { headers: { Authorization: `Bearer ${jwt}` } });
const cron = () => post('/api/telegram-dispatch', {}, { headers: { Authorization: 'Bearer cron' } });

beforeEach(() => {
  b = createBackend();
  vi.stubGlobal('fetch', b.fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

describe('Foto & tiket sekali pakai', () => {
  it('satu verifikasi cukup untuk foto + laporan, tiket hangus setelah dipakai', async () => {
    const up = await uploadPhoto('perangkat-1');
    expect(up.status).toBe(200);
    expect(up.json).not.toHaveProperty('publicUrl');
    const body = report('perangkat-1', { turnstile_token: '', photo_file_name: up.json.fileName, report_ticket: up.json.reportTicket });
    const ok = await post('/api/reports', body);
    expect(ok.status).toBe(201);
    expect(ok.json.data.photo_url).toBe('');
    expect((await post('/api/reports', body)).status).toBe(409);
    expect(b.db.uploaded_photos[0].ticket_hash).toBeNull();
  });

  it('menolak tiket palsu, milik perangkat lain, kedaluwarsa, dan foto tanpa tiket', async () => {
    const up = (await uploadPhoto('perangkat-1')).json;
    const base = { turnstile_token: '', photo_file_name: up.fileName };
    expect((await post('/api/reports', report('perangkat-1', { ...base, report_ticket: 'a'.repeat(64) }))).status).toBe(409);
    expect((await post('/api/reports', report('perangkat-2', { ...base, report_ticket: up.reportTicket }))).status).toBe(409);
    expect((await post('/api/reports', report('perangkat-1', { photo_file_name: up.fileName }))).status).toBe(400);
    expect((await post('/api/reports', report('perangkat-1', { turnstile_token: '', report_ticket: up.reportTicket }))).status).toBe(400);
    b.db.uploaded_photos[0].ticket_expires_at = '2020-01-01T00:00:00.000Z';
    expect((await post('/api/reports', report('perangkat-1', { ...base, report_ticket: up.reportTicket }))).status).toBe(409);
    expect(b.db.flood_reports).toHaveLength(0);
  });

  it('token Turnstile bekas dan URL foto bebas ditolak', async () => {
    const tok = ts();
    expect((await post('/api/reports', report('perangkat-1', { turnstile_token: tok }))).status).toBe(201);
    expect((await post('/api/reports', report('perangkat-1', { turnstile_token: tok }))).status).toBe(403);
    expect((await post('/api/reports', report('perangkat-1', { photo_url: 'https://lain.test/a.jpg' }))).status).toBe(400);
  });
});

describe('Moderasi', () => {
  it('foto baru publik setelah ditinjau, semua tindakan masuk log, hidden tetap hidden', async () => {
    const up = (await uploadPhoto('perangkat-1')).json;
    const made = await post('/api/reports', report('perangkat-1', { turnstile_token: '', photo_file_name: up.fileName, report_ticket: up.reportTicket }));
    const id = made.json.data.id;
    const list = await (await b.call('/api/admin-moderation', { headers: { Authorization: 'Bearer admin-jwt' } })).json();
    expect(list.photos[0].url).toContain(up.fileName);

    expect((await admin({ report_id: id, action: 'verify' })).json.data.photo_url).toContain(up.fileName);
    expect((await admin({ report_id: id, action: 'unverify' })).json.data.photo_url).toBe('');
    expect((await admin({ report_id: id, action: 'set_severity', severity: 'high' })).json.data.severity).toBe('high');
    expect((await admin({ report_id: id, action: 'set_severity', severity: 'hidden' })).status).toBe(400);
    expect((await admin({ report_id: id, action: 'hide' })).json.data.status).toBe('hidden');
    expect(b.db.admin_audit_logs.map((l) => l.action)).toEqual(['report_verify', 'report_unverify', 'report_set_severity', 'report_hide']);
    expect((await admin({ report_id: 'tidak-ada', action: 'hide' })).status).toBe(404);
  });

  it('user biasa, user_metadata palsu, dan tanpa token ditolak', async () => {
    expect((await admin({ report_id: 'x', action: 'hide' }, 'user-jwt')).status).toBe(403);
    expect((await post('/api/admin-moderation', { report_id: 'x', action: 'hide' })).status).toBe(401);
  });
});

describe('Notifikasi Telegram', () => {
  const subscribe = () => b.db.telegram_subscriptions.push({
    id: 's1', telegram_chat_id: 7, first_name: 'Budi', label: 'Rumah', latitude: -2.97, longitude: 104.77,
    radius_km: 2, notify_reports: true, notify_bmkg: true, is_paused: false
  });

  it('3 perangkat dari 1 jaringan tidak memicu notifikasi, jaringan kedua memicu sekali saja', async () => {
    subscribe();
    for (const d of ['palsu-aaa1', 'palsu-aaa2', 'palsu-aaa3']) await post('/api/reports', report(d));
    expect((await cron()).json.sent).toBe(0);
    b.state.ip('198.51.100.9');
    await post('/api/reports', report('warga-lain1'));
    expect((await cron()).json.sent).toBe(1);
    expect(b.log.telegram[0].text).not.toContain('Jl Rahasia Warga');
    await post('/api/reports', report('warga-lain2', { latitude: -2.9701 }));
    expect((await cron()).json.sent).toBe(0); // cooldown kejadian yang sama
  });

  it('laporan Telegram dari akun berbeda dihitung sebagai sumber berbeda', async () => {
    subscribe();
    const hook = (u) => post('/api/telegram-webhook', u, { headers: { 'X-Telegram-Bot-Api-Secret-Token': 'wh' } });
    for (const id of [101, 102, 103]) {
      const from = { first_name: 'Warga' };
      const chat = { id };
      await hook({ message: { chat, from, text: '/lapor' } });
      await hook({ message: { chat, from, location: { latitude: -2.97, longitude: 104.77 } } });
      await hook({ callback_query: { id: 'q', from, message: { chat }, data: 'lapor_betis' } });
    }
    expect(b.db.flood_reports).toHaveLength(3);
    expect(b.db.flood_reports[0].depth_category).toBe('betis');
    expect((await cron()).json.sent).toBe(1);
  });

  it('pembersihan 7 hari berjalan tiap cron walau bot belum aktif, dan butuh otorisasi', async () => {
    await post('/api/telegram-dispatch', {}, { headers: { Authorization: 'Bearer cron' }, env: { ...ENV, TELEGRAM_BOT_TOKEN: '' } });
    expect(b.log.rpc).toEqual(['rpc/purge_old_identifiers']);
    expect((await post('/api/telegram-dispatch', {})).status).toBe(401);
    expect(b.log.rpc).toHaveLength(1);
  });

  it('foto yatim dihapus oleh cron, foto milik laporan tidak', async () => {
    const old = '2020-01-01T00:00:00.000Z';
    b.db.uploaded_photos.push(
      { file_name: 'yatim.jpg', used_by_report_id: null, created_at: old },
      { file_name: 'dipakai.jpg', used_by_report_id: 'r1', created_at: old }
    );
    await cron();
    expect(b.log.deletedPhotos).toEqual(['yatim.jpg']);
    expect(b.db.uploaded_photos.map((p) => p.file_name)).toEqual(['dipakai.jpg']);
  });

  it('prompt Gemini tidak memuat nama, label, atau nama lokasi warga', async () => {
    subscribe();
    await post('/api/reports', report('perangkat-1'));
    const res = await post('/api/telegram-webhook',
      { message: { chat: { id: 7 }, from: { first_name: 'Budi' }, text: '/cek' } },
      { headers: { 'X-Telegram-Bot-Api-Secret-Token': 'wh' } });
    expect(res.status).toBe(200);
    expect(b.log.gemini).toHaveLength(1);
    expect(b.log.gemini[0]).not.toMatch(/Budi|Rumah|Jl Rahasia Warga/);
    expect(b.log.telegram.at(-1).text).toContain('Halo Budi!');
  });
});

describe('Kelengkapan paket', () => {
  it('berkas penting ada dan build menolak site key kosong', () => {
    for (const f of ['.github/workflows/telegram-dispatch.yml', '.gitignore', '.env.example']) {
      expect(fs.existsSync(path.resolve(f)), f).toBe(true);
    }
    expect(fs.readFileSync(path.resolve('vite.config.js'), 'utf8')).toContain('VITE_TURNSTILE_SITE_KEY kosong');
  });
});
