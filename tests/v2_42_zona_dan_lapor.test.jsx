import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createBackend } from './helpers/mockBackend.js';
import { DataService } from '../src/lib/dataService.js';
import { titikRawanTerdekat } from '../src/lib/geo.js';

let b;
const LOK = { latitude: -2.9608, longitude: 104.7383 };
const from = { first_name: 'Budi' };
const kirim = async (u) => {
  const n = b.log.telegram.length;
  await b.call('/api/telegram-webhook', { method: 'POST', headers: { 'X-Telegram-Bot-Api-Secret-Token': 'wh' }, body: JSON.stringify(u) });
  return b.log.telegram.slice(n).map((m) => m.text).join('\n');
};
const chat = (text) => kirim({ message: { chat: { id: 7 }, from, text } });
const lokasi = () => kirim({ message: { chat: { id: 7 }, from, location: LOK } });
const tombol = (data) => kirim({ callback_query: { id: 'q', from, message: { chat: { id: 7 } }, data } });
const maju = (menit) => vi.setSystemTime(new Date(Date.now() + menit * 60000));

beforeEach(() => {
  b = createBackend();
  vi.stubGlobal('fetch', b.fetchMock);
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-16T20:00:00+07:00') });
  vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe('Lokasi untuk daftar tidak tertukar dengan laporan banjir', () => {
  it('alur normal: /lapor, lokasi, kedalaman membuat satu laporan', async () => {
    await chat('/lapor');
    expect(await lokasi()).toContain('Langkah 2/2');
    await tombol('lapor_betis');
    expect(b.db.flood_reports).toHaveLength(1);
    expect(b.db.flood_reports[0].in_risk_zone).toBe(true);
  });
  it('kasus nyata: /lapor ditinggal, tanya hujan, lalu kirim lokasi = mendaftar', async () => {
    await chat('/lapor');
    await chat('Hujan gak di palembang sekarang?');
    expect(await lokasi()).toContain('Pilih radius');
  });
  it('/lapor basi setelah 10 menit', async () => {
    await chat('/lapor');
    maju(11);
    expect(await lokasi()).toContain('Pilih radius');
  });
  it('tombol kedalaman lama tidak membuat laporan setelah /start atau 10 menit', async () => {
    await chat('/lapor'); await lokasi(); await chat('/start');
    await tombol('lapor_betis');
    await chat('/lapor'); await lokasi(); maju(11);
    await tombol('lapor_betis');
    expect(b.db.flood_reports).toHaveLength(0);
  });
  it('tombol kedalaman sebelum lokasi, dan tombol radius saat melapor, tidak menyimpan apa pun', async () => {
    await chat('/lapor');
    await tombol('lapor_betis'); await tombol('rad_2');
    expect(b.db.flood_reports).toHaveLength(0);
    expect(b.db.telegram_subscriptions).toHaveLength(0);
  });
});

describe('Tanpa zona ilustratif', () => {
  it('tidak ada poligon bawaan', async () => {
    localStorage.clear();
    expect(await DataService.fetchRiskLayers()).toEqual([]);
  });
  it('jarak ke titik rawan terdekat', () => {
    expect(titikRawanTerdekat(-2.9608, 104.7383)).toMatchObject({ id: 'hs-simpang-polda', dekat: true });
    expect(titikRawanTerdekat(-3.03, 104.78).dekat).toBe(false);
  });
  it('server menghitung sendiri kedekatan, tidak percaya kiriman browser', async () => {
    const r = await b.call('/api/reports', { method: 'POST', body: JSON.stringify({ action: 'create', device_token: 'perangkat-9', turnstile_token: 'ts-z', location_name: 'Jakabaring', latitude: -3.03, longitude: 104.78, depth_category: 'betis', in_risk_zone: true }) });
    expect(r.status).toBe(201);
    expect(b.db.flood_reports[0].in_risk_zone).toBe(false);
  });
});
