import React from 'react';
import fs from 'node:fs';
import path from 'node:path';
import { webcrypto } from 'node:crypto';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import { onRequest as reportsHandler } from '../functions/api/reports.js';
import { onRequest as uploadPhotoHandler } from '../functions/api/upload-photo.js';
import { sanitizeArchiveRows } from '../functions/api/archive.js';
import { onRequestPost as telegramWebhookHandler } from '../functions/api/telegram-webhook.js';
import { buildReportClusters } from '../functions/api/telegram-dispatch.js';
import { onRequest as adminModerationHandler } from '../functions/api/admin-moderation.js';
import ReportDetailCard from '../src/components/ReportDetailCard.jsx';

if (!globalThis.crypto || !globalThis.crypto.subtle) {
  Object.defineProperty(globalThis, 'crypto', { value: webcrypto, configurable: true });
}

const BASE_ENV = {
  SUPABASE_URL: 'https://example.supabase.co',
  SUPABASE_SERVICE_ROLE_KEY: 'sb_secret_mock',
  SUPABASE_ANON_KEY: 'sb_anon_mock',
  TURNSTILE_SECRET_KEY: 'turnstile_secret_mock',
  REPORT_HASH_SECRET: 'hmac_secret_mock',
  NODE_ENV: 'production'
};

describe('V2.36 TDD — 7 Perbaikan Keamanan & Integritas', () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  // 1. VOTE + ARCHIVE
  it('1. VOTE & ARSIP: menolak vote pada laporan kedaluwarsa/non-active (409), membatasi umur 12 jam, dan menghapus id dari /api/archive', async () => {
    // 1a. Archive tidak boleh mengandung kolom id
    const arc = sanitizeArchiveRows([
      {
        id: 'uuid-123',
        created_at: '2026-12-01T00:00:00Z',
        expires_at: '2026-12-01T03:00:00Z',
        location_name: 'Simpang Polda',
        latitude: -2.96075,
        longitude: 104.73825,
        severity: 'medium',
        water_depth_cm: 30,
        depth_category: 'betis',
        status: 'receded',
        is_verified: true,
        still_flooded_count: 2,
        receded_count: 2,
        in_risk_zone: true
      }
    ]);
    expect('id' in arc[0]).toBe(false);

    // 1b. Vote pada laporan kedaluwarsa ditolak 409
    globalThis.fetch = vi.fn(async (url) => {
      if (String(url).includes('siteverify')) {
        return { ok: true, json: async () => ({ success: true }) };
      }
      if (String(url).includes('rate_limit_events')) {
        return { ok: true, text: async () => '[]', json: async () => [] };
      }
      if (String(url).includes('flood_reports?id=eq.rep-exp')) {
        return {
          ok: true,
          text: async () =>
            JSON.stringify([
              {
                id: 'rep-exp',
                created_at: new Date(Date.now() - 5 * 3600 * 1000).toISOString(),
                expires_at: new Date(Date.now() - 60 * 1000).toISOString(),
                status: 'active',
                still_flooded_count: 1,
                receded_count: 0
              }
            ])
        };
      }
      if (String(url).includes('flood_reports?id=eq.rep-receded')) {
        return {
          ok: true,
          text: async () =>
            JSON.stringify([
              {
                id: 'rep-receded',
                created_at: new Date(Date.now() - 1 * 3600 * 1000).toISOString(),
                expires_at: new Date(Date.now() + 2 * 3600 * 1000).toISOString(),
                status: 'receded',
                still_flooded_count: 1,
                receded_count: 2
              }
            ])
        };
      }
      return { ok: true, text: async () => '[]', json: async () => [] };
    });

    const reqExp = new Request('https://example.com/api/reports', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '198.51.100.1' },
      body: JSON.stringify({
        action: 'vote',
        device_token: 'device-token-123456',
        turnstile_token: 'valid-ts-token',
        report_id: 'rep-exp',
        vote: 'still'
      })
    });
    const resExp = await reportsHandler({ request: reqExp, env: BASE_ENV });
    expect(resExp.status).toBe(409);

    // 1c. Vote pada laporan status bukan active ('receded') juga ditolak 409
    const reqReceded = new Request('https://example.com/api/reports', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '198.51.100.1' },
      body: JSON.stringify({
        action: 'vote',
        device_token: 'device-token-123456',
        turnstile_token: 'valid-ts-token',
        report_id: 'rep-receded',
        vote: 'still'
      })
    });
    const resReceded = await reportsHandler({ request: reqReceded, env: BASE_ENV });
    expect(resReceded.status).toBe(409);

    // 1d. Batas umur total laporan maksimal 12 jam dari created_at
    let patchedBody = null;
    const created11hAgo = Date.now() - 11.5 * 3600 * 1000;
    globalThis.fetch = vi.fn(async (url, opts = {}) => {
      const u = String(url);
      if (u.includes('siteverify')) return { ok: true, json: async () => ({ success: true }) };
      if (u.includes('rate_limit_events')) return { ok: true, text: async () => '[]' };
      if (u.includes('flood_reports?id=eq.rep-cap') && (!opts.method || opts.method === 'GET')) {
        return {
          ok: true,
          text: async () =>
            JSON.stringify([
              {
                id: 'rep-cap',
                created_at: new Date(created11hAgo).toISOString(),
                expires_at: new Date(Date.now() + 20 * 60 * 1000).toISOString(),
                status: 'active',
                still_flooded_count: 1,
                receded_count: 0
              }
            ])
        };
      }
      if (u.includes('flood_report_votes') && opts.method === 'GET') {
        return { ok: true, text: async () => JSON.stringify([{ vote: 'still', actor_hash: 'a1', ip_hash: 'i1' }]) };
      }
      if (u.includes('flood_reports?id=eq.rep-cap') && opts.method === 'PATCH') {
        patchedBody = JSON.parse(opts.body);
        return {
          ok: true,
          text: async () => JSON.stringify([{ id: 'rep-cap', ...patchedBody }])
        };
      }
      return { ok: true, text: async () => '[]' };
    });

    const reqCap = new Request('https://example.com/api/reports', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '198.51.100.10' },
      body: JSON.stringify({
        action: 'vote',
        device_token: 'device-token-cap-1234',
        turnstile_token: 'valid-ts-token',
        report_id: 'rep-cap',
        vote: 'still'
      })
    });
    const resCap = await reportsHandler({ request: reqCap, env: BASE_ENV });
    expect(resCap.status).toBe(200);
    expect(patchedBody).not.toBeNull();
    const maxAllowedExpiry = created11hAgo + 12 * 3600 * 1000;
    expect(new Date(patchedBody.expires_at).getTime()).toBeLessThanOrEqual(maxAllowedExpiry + 1000);
  });

  // 2. ANTI-PENYALAHGUNAAN (Turnstile fail-closed di prod + DB rate limit + 2 token & 2 IP berbeda untuk surut)
  it('2. ANTI-PENYALAHGUNAAN: fail-closed (503) tanpa TURNSTILE_SECRET_KEY, DB rate limit (tanpa Map), dan surut butuh >=2 token & >=2 IP berbeda', async () => {
    const prodNoSecretEnv = {
      SUPABASE_URL: 'https://example.supabase.co',
      SUPABASE_SERVICE_ROLE_KEY: 'sb_secret_mock',
      NODE_ENV: 'production'
    };
    const req = new Request('https://example.com/api/reports', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '198.51.100.2' },
      body: JSON.stringify({
        action: 'vote',
        device_token: 'device-token-123456',
        report_id: 'rep-1',
        vote: 'still'
      })
    });
    const res = await reportsHandler({ request: req, env: prodNoSecretEnv });
    expect(res.status).toBe(503);

    const fd = new FormData();
    fd.append('device_token', 'device-token-123456');
    const uploadRes = await uploadPhotoHandler({
      request: new Request('https://example.com/api/upload-photo', {
        method: 'POST',
        headers: { 'CF-Connecting-IP': '198.51.100.2' },
        body: fd
      }),
      env: prodNoSecretEnv
    });
    expect(uploadRes.status).toBe(503);

    const uploadSrc = fs.readFileSync(path.resolve('functions/api/upload-photo.js'), 'utf8');
    expect(uploadSrc).not.toMatch(/new Map\(\)/);
    expect(uploadSrc).toMatch(/rate_limit_events/);

    // 2c. Surut tidak boleh aktif jika 2 token berasal dari 1 IP yang sama
    let patchSameIp = null;
    globalThis.fetch = vi.fn(async (url, opts = {}) => {
      const u = String(url);
      if (u.includes('siteverify')) return { ok: true, json: async () => ({ success: true }) };
      if (u.includes('rate_limit_events')) return { ok: true, text: async () => '[]' };
      if (u.includes('flood_reports?id=eq.rep-ip') && (!opts.method || opts.method === 'GET')) {
        return {
          ok: true,
          text: async () =>
            JSON.stringify([
              {
                id: 'rep-ip',
                created_at: new Date(Date.now() - 30 * 60 * 1000).toISOString(),
                expires_at: new Date(Date.now() + 2 * 3600 * 1000).toISOString(),
                status: 'active',
                still_flooded_count: 1,
                receded_count: 1
              }
            ])
        };
      }
      if (u.includes('flood_report_votes') && opts.method === 'GET') {
        return {
          ok: true,
          text: async () =>
            JSON.stringify([
              { vote: 'receded', actor_hash: 'tok-1', ip_hash: 'same-ip' },
              { vote: 'receded', actor_hash: 'tok-2', ip_hash: 'same-ip' }
            ])
        };
      }
      if (u.includes('flood_reports?id=eq.rep-ip') && opts.method === 'PATCH') {
        patchSameIp = JSON.parse(opts.body);
        return { ok: true, text: async () => JSON.stringify([{ id: 'rep-ip', ...patchSameIp }]) };
      }
      return { ok: true, text: async () => '[]' };
    });

    const reqSameIp = new Request('https://example.com/api/reports', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '198.51.100.9' },
      body: JSON.stringify({
        action: 'vote',
        device_token: 'device-token-sameip-2',
        turnstile_token: 'valid-ts-token',
        report_id: 'rep-ip',
        vote: 'receded'
      })
    });
    const resSameIp = await reportsHandler({ request: reqSameIp, env: BASE_ENV });
    expect(resSameIp.status).toBe(200);
    expect(patchSameIp.status).toBe('active');

    // 2d. Surut aktif jika >= 2 token berbeda DAN >= 2 IP berbeda
    let patchDiffIp = null;
    globalThis.fetch = vi.fn(async (url, opts = {}) => {
      const u = String(url);
      if (u.includes('siteverify')) return { ok: true, json: async () => ({ success: true }) };
      if (u.includes('rate_limit_events')) return { ok: true, text: async () => '[]' };
      if (u.includes('flood_reports?id=eq.rep-ip2') && (!opts.method || opts.method === 'GET')) {
        return {
          ok: true,
          text: async () =>
            JSON.stringify([
              {
                id: 'rep-ip2',
                created_at: new Date(Date.now() - 30 * 60 * 1000).toISOString(),
                expires_at: new Date(Date.now() + 2 * 3600 * 1000).toISOString(),
                status: 'active',
                still_flooded_count: 1,
                receded_count: 1
              }
            ])
        };
      }
      if (u.includes('flood_report_votes') && opts.method === 'GET') {
        return {
          ok: true,
          text: async () =>
            JSON.stringify([
              { vote: 'receded', actor_hash: 'tok-1', ip_hash: 'ip-A' },
              { vote: 'receded', actor_hash: 'tok-2', ip_hash: 'ip-B' }
            ])
        };
      }
      if (u.includes('flood_reports?id=eq.rep-ip2') && opts.method === 'PATCH') {
        patchDiffIp = JSON.parse(opts.body);
        return { ok: true, text: async () => JSON.stringify([{ id: 'rep-ip2', ...patchDiffIp }]) };
      }
      return { ok: true, text: async () => '[]' };
    });

    const reqDiffIp = new Request('https://example.com/api/reports', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '198.51.100.11' },
      body: JSON.stringify({
        action: 'vote',
        device_token: 'device-token-diffip-2',
        turnstile_token: 'valid-ts-token',
        report_id: 'rep-ip2',
        vote: 'receded'
      })
    });
    const resDiffIp = await reportsHandler({ request: reqDiffIp, env: BASE_ENV });
    expect(resDiffIp.status).toBe(200);
    expect(patchDiffIp.status).toBe('receded');
  });

  // 3. FOTO: tolak URL bebas di /api/reports & sembunyikan foto belum ditinjau pengelola
  it('3. FOTO: /api/reports menolak photo_url bebas & ReportDetailCard hanya menampilkan foto jika is_verified=true', async () => {
    globalThis.fetch = vi.fn(async (url) => {
      if (String(url).includes('siteverify')) {
        return { ok: true, json: async () => ({ success: true }) };
      }
      return { ok: true, text: async () => '[]', json: async () => [] };
    });

    const req = new Request('https://example.com/api/reports', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '198.51.100.3' },
      body: JSON.stringify({
        action: 'create',
        device_token: 'device-token-123456',
        turnstile_token: 'valid-ts-token',
        location_name: 'Jl. Sudirman',
        latitude: -2.976,
        longitude: 104.745,
        depth_category: 'betis',
        photo_url: 'https://evil.example.com/phish.jpg'
      })
    });
    const res = await reportsHandler({ request: req, env: BASE_ENV });
    expect(res.status).toBe(400);

    // ReportDetailCard: foto belum ditinjau tidak boleh dirender sebagai <img>
    const { rerender } = render(
      <ReportDetailCard
        report={{
          id: 'r1',
          location_name: 'Simpang Polda',
          latitude: -2.96075,
          longitude: 104.73825,
          severity: 'medium',
          water_depth_cm: 30,
          status: 'active',
          is_verified: false,
          photo_url: 'https://example.supabase.co/storage/v1/object/public/report-photos/flood_1.jpg',
          created_at: new Date().toISOString(),
          still_flooded_count: 1,
          receded_count: 0
        }}
        onClose={() => {}}
        onVote={() => {}}
      />
    );
    expect(screen.queryByRole('img', { name: 'Simpang Polda' })).toBeNull();

    // Setelah is_verified=true, foto tampil
    rerender(
      <ReportDetailCard
        report={{
          id: 'r1',
          location_name: 'Simpang Polda',
          latitude: -2.96075,
          longitude: 104.73825,
          severity: 'medium',
          water_depth_cm: 30,
          status: 'active',
          is_verified: true,
          photo_url: 'https://example.supabase.co/storage/v1/object/public/report-photos/flood_1.jpg',
          created_at: new Date().toISOString(),
          still_flooded_count: 1,
          receded_count: 0
        }}
        onClose={() => {}}
        onVote={() => {}}
      />
    );
    expect(screen.getByRole('img', { name: 'Simpang Polda' })).toBeTruthy();
  });

  // 4. ADMIN: .select(PUBLIC_REPORT_COLUMNS) bukan .select()
  it('4. ADMIN: dataService.updateReport memakai .select(PUBLIC_REPORT_COLUMNS), bukan .select() kosong', () => {
    const dsSrc = fs.readFileSync(path.resolve('src/lib/dataService.js'), 'utf8');
    const updateBlock = dsSrc.slice(dsSrc.indexOf('async updateReport('), dsSrc.indexOf('async deleteReport('));
    expect(updateBlock).toContain('.select(PUBLIC_REPORT_COLUMNS)');
    expect(updateBlock).not.toMatch(/\.select\(\s*\)/);
  });

  // 5. TELEGRAM: min 3 reporter_hash berbeda, webhook fail-closed tanpa secret, template tetap tanpa AI, depth_category sama dengan web
  it('5. TELEGRAM: webhook tolak jika secret kosong, klaster min 3 reporter_hash berbeda, tanpa AI untuk notifikasi bahaya, depth_category seragam', async () => {
    const reqNoSecret = new Request('https://example.com/api/telegram-webhook', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ update_id: 1 })
    });
    const resNoSecret = await telegramWebhookHandler({
      request: reqNoSecret,
      env: { TELEGRAM_BOT_TOKEN: '123:abc' }
    });
    expect(resNoSecret.status).toBe(503);

    const nowIso = new Date().toISOString();
    // 3 laporan tapi hanya 2 reporter_hash berbeda -> tidak boleh membentuk klaster
    const twoReporters = buildReportClusters([
      { id: '1', created_at: nowIso, latitude: -2.96, longitude: 104.73, location_name: 'Simpang Polda', reporter_hash: 'h1', severity: 'medium', water_depth_cm: 30 },
      { id: '2', created_at: nowIso, latitude: -2.9601, longitude: 104.7301, location_name: 'Simpang Polda', reporter_hash: 'h1', severity: 'medium', water_depth_cm: 35 },
      { id: '3', created_at: nowIso, latitude: -2.9602, longitude: 104.7302, location_name: 'Simpang Polda', reporter_hash: 'h2', severity: 'high', water_depth_cm: 45 }
    ]);
    expect(twoReporters.length).toBe(0);

    // 3 laporan dari 3 reporter_hash berbeda -> membentuk klaster
    const threeReporters = buildReportClusters([
      { id: '1', created_at: nowIso, latitude: -2.96, longitude: 104.73, location_name: 'Simpang Polda', ip_hash: 'ip-1', reporter_hash: 'h1', severity: 'medium', water_depth_cm: 30 },
      { id: '2', created_at: nowIso, latitude: -2.9601, longitude: 104.7301, location_name: 'Simpang Polda', ip_hash: 'ip-2', reporter_hash: 'h2', severity: 'medium', water_depth_cm: 35 },
      { id: '3', created_at: nowIso, latitude: -2.9602, longitude: 104.7302, location_name: 'Simpang Polda', ip_hash: 'ip-3', reporter_hash: 'h3', severity: 'high', water_depth_cm: 45 }
    ]);
    expect(threeReporters.length).toBe(1);
    expect(threeReporters[0].count).toBe(3);

    const dispatchSrc = fs.readFileSync(path.resolve('functions/api/telegram-dispatch.js'), 'utf8');
    expect(dispatchSrc).not.toContain('personalizeWithGemini');

    const webhookSrc = fs.readFileSync(path.resolve('functions/api/telegram-webhook.js'), 'utf8');
    expect(webhookSrc).toContain('mata_kaki:');
    expect(webhookSrc).toContain('betis:');
    expect(webhookSrc).toContain('lutut:');
    expect(webhookSrc).toContain('paha_lebih:');
    expect(webhookSrc).toContain('tidak_tahu:');
  });

  // 6. MODERASI: daftar report_flags, status 'hidden', admin_audit_logs, CHECK constraint
  it('6. MODERASI: /api/admin-moderation tolak 401/403 non-admin, terima 200 admin untuk status hidden + admin_audit_logs', async () => {
    // 6a. Tanpa token -> 401
    const res401 = await adminModerationHandler({
      request: new Request('https://example.com/api/admin-moderation', { method: 'GET' }),
      env: BASE_ENV
    });
    expect(res401.status).toBe(401);

    // 6b. Token valid tapi bukan admin -> 403
    globalThis.fetch = vi.fn(async (url) => {
      if (String(url).includes('/auth/v1/user')) {
        return {
          ok: true,
          json: async () => ({ id: 'u1', email: 'warga@example.com', app_metadata: { role: 'user' } })
        };
      }
      return { ok: true, text: async () => '[]' };
    });
    const res403 = await adminModerationHandler({
      request: new Request('https://example.com/api/admin-moderation', {
        method: 'GET',
        headers: { Authorization: 'Bearer user-jwt' }
      }),
      env: BASE_ENV
    });
    expect(res403.status).toBe(403);

    // 6c. Admin valid -> POST action=hide -> status 'hidden' & tulis admin_audit_logs
    let auditPayload = null;
    globalThis.fetch = vi.fn(async (url, opts = {}) => {
      const u = String(url);
      if (u.includes('/auth/v1/user')) {
        return {
          ok: true,
          json: async () => ({ id: 'admin-1', email: 'admin@jingokbanyu.id', app_metadata: { role: 'admin' } })
        };
      }
      if (u.includes('admin_audit_logs') && opts.method === 'POST') {
        auditPayload = JSON.parse(opts.body);
        return { ok: true, text: async () => JSON.stringify([auditPayload]) };
      }
      return { ok: true, text: async () => JSON.stringify([{ id: 'rep-9', status: 'hidden' }]) };
    });
    const res200 = await adminModerationHandler({
      request: new Request('https://example.com/api/admin-moderation', {
        method: 'POST',
        headers: { Authorization: 'Bearer admin-jwt', 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'hide', report_id: 'rep-9', note: 'Laporan palsu' })
      }),
      env: BASE_ENV
    });
    expect(res200.status).toBe(200);
    expect(auditPayload).not.toBeNull();
    expect(auditPayload.action).toBe('report_hide');

    const migSrc = fs.readFileSync(path.resolve('supabase/v2_37_langkah_1_aplikasi.sql'), 'utf8');
    expect(migSrc).toContain("'hidden'");
    expect(migSrc).toContain('rate_limit_events');
    expect(migSrc).toContain('uploaded_photos');
  });

  // 7. DOKUMENTASI: schema.sql aman & README ada panduan keamanan
  it('7. DOKUMENTASI: schema.sql memakai policy aman (tidak ada policy publik INSERT/UPDATE) dan README terdokumentasi', () => {
    const schemaSrc = fs.readFileSync(path.resolve('supabase/schema.sql'), 'utf8');
    expect(schemaSrc).not.toContain('Publik dapat membuat laporan');
    expect(schemaSrc).not.toContain('Publik dapat memperbarui counter validasi');
    expect(schemaSrc).toContain("app_metadata' ->> 'role') = 'admin'");
    expect(schemaSrc).toContain("'hidden'");

    const readmeSrc = fs.readFileSync(path.resolve('README_DEPLOY.md'), 'utf8');
    expect(readmeSrc).toMatch(/TURNSTILE_SECRET_KEY/i);
    expect(readmeSrc).toMatch(/app_metadata/i);
    expect(readmeSrc).toMatch(/TELEGRAM_WEBHOOK_SECRET/i);
  });
});
