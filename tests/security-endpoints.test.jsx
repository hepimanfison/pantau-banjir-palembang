import { describe, it, expect, vi, afterEach } from 'vitest';
import { onRequest as adminCheckHandler } from '../functions/api/admin-check.js';
import { onRequestPost as telegramDispatchHandler } from '../functions/api/telegram-dispatch.js';
import { onRequest as archiveHandler, sanitizeArchiveRows } from '../functions/api/archive.js';

const MOCK_ENV = {
  SUPABASE_URL: 'https://example.supabase.co',
  SUPABASE_SERVICE_ROLE_KEY: 'sb_secret_mock_key',
  CRON_SECRET: 'cron_secret_mock',
  TELEGRAM_BOT_TOKEN: '123456:mock_bot'
};

describe('Endpoint Pengelola (JWT + app_metadata.role = admin)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('mengembalikan 401 jika dipanggil tanpa token Authorization', async () => {
    const req = new Request('https://example.com/api/admin-check', { method: 'GET' });
    const res = await adminCheckHandler({ request: req, env: MOCK_ENV });
    expect(res.status).toBe(401);

    const reqDispatch = new Request('https://example.com/api/telegram-dispatch', { method: 'POST' });
    const resDispatch = await telegramDispatchHandler({ request: reqDispatch, env: MOCK_ENV });
    expect(resDispatch.status).toBe(401);
  });

  it('mengembalikan 403 untuk user login biasa (bukan admin) maupun user_metadata palsu', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        id: 'user-biasa-1',
        email: 'warga@example.com',
        app_metadata: { provider: 'email' },
        user_metadata: { role: 'admin' } // spoofed user_metadata HARUS ditolak!
      })
    });

    const req = new Request('https://example.com/api/admin-check', {
      method: 'GET',
      headers: { Authorization: 'Bearer valid_user_jwt' }
    });
    const res = await adminCheckHandler({ request: req, env: MOCK_ENV });
    expect(res.status).toBe(403);

    const reqDispatch = new Request('https://example.com/api/telegram-dispatch', {
      method: 'POST',
      headers: { Authorization: 'Bearer valid_user_jwt' }
    });
    const resDispatch = await telegramDispatchHandler({ request: reqDispatch, env: MOCK_ENV });
    expect(resDispatch.status).toBe(403);
  });

  it('mengembalikan 200 untuk admin valid dengan app_metadata.role = admin', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        id: 'admin-1',
        email: 'admin@example.com',
        app_metadata: { provider: 'email', role: 'admin' },
        user_metadata: {}
      })
    });

    const req = new Request('https://example.com/api/admin-check', {
      method: 'GET',
      headers: { Authorization: 'Bearer valid_admin_jwt' }
    });
    const res = await adminCheckHandler({ request: req, env: MOCK_ENV });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.ok).toBe(true);
    expect(body.admin).toBe(true);
  });
});

describe('Endpoint Arsip Anonim (/api/archive)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('menghapus photo_url, description, reporter_hash, mengecualikan laporan tersembunyi, dan tetap menyertakan laporan lama/kedaluwarsa', async () => {
    const sampleRows = [
      {
        id: 'rep-expired',
        created_at: '2026-11-01T08:00:00Z',
        expires_at: '2026-11-01T11:00:00Z',
        location_name: 'Simpang Polda',
        latitude: -2.96075123,
        longitude: 104.73825987,
        severity: 'medium',
        water_depth_cm: 35,
        depth_category: 'betis',
        description: 'Nomor HP saya 081234567890',
        photo_url: 'https://example.supabase.co/storage/v1/object/public/report-photos/a.jpg',
        reporter_hash: 'secret_hmac_hash',
        status: 'receded',
        is_verified: true,
        still_flooded_count: 3,
        receded_count: 2,
        in_risk_zone: true
      },
      {
        id: 'rep-hidden',
        created_at: '2026-12-10T08:00:00Z',
        expires_at: '2026-12-10T11:00:00Z',
        location_name: 'Laporan Disembunyikan',
        latitude: -2.97,
        longitude: 104.75,
        status: 'hidden',
        description: 'Spam'
      }
    ];

    const cleaned = sanitizeArchiveRows(sampleRows);
    expect(cleaned).toHaveLength(1);
    expect('id' in cleaned[0]).toBe(false);
    expect(cleaned[0].location_name).toBe('Simpang Polda');
    expect(cleaned[0].latitude).toBe(-2.9608);
    expect(cleaned[0].longitude).toBe(104.7383);
    expect('photo_url' in cleaned[0]).toBe(false);
    expect('description' in cleaned[0]).toBe(false);
    expect('reporter_hash' in cleaned[0]).toBe(false);

    // Uji handler HTTP /api/archive termasuk batas maksimum 1000 baris
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => sampleRows
    });

    const req = new Request('https://example.com/api/archive?days=90&limit=99999', {
      method: 'GET',
      headers: { 'CF-Connecting-IP': '203.0.113.10' }
    });
    const res = await archiveHandler({ request: req, env: MOCK_ENV });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.ok).toBe(true);
    expect(body.limit).toBe(1000);
    expect(body.count).toBe(1);
    expect(body.rows[0].photo_url).toBeUndefined();
    expect(body.rows[0].description).toBeUndefined();
    expect(body.rows[0].reporter_hash).toBeUndefined();
  });
});
