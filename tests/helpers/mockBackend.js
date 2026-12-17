// Backend tiruan: PostgREST, Storage, Turnstile (token sekali pakai), Telegram, Gemini.
// Handler /api yang dijalankan adalah kode asli dari folder functions.
import { onRequest as reports } from '../../functions/api/reports.js';
import { onRequest as upload } from '../../functions/api/upload-photo.js';
import { onRequest as archive } from '../../functions/api/archive.js';
import { onRequest as moderation } from '../../functions/api/admin-moderation.js';
import { onRequestPost as dispatch } from '../../functions/api/telegram-dispatch.js';
import { onRequestPost as berita } from '../../functions/api/berita-banjir.js';
import { lupakanTitik } from '../../src/lib/titikRawan.js';
import { onRequestPost as webhook } from '../../functions/api/telegram-webhook.js';

export const ENV = {
  SUPABASE_URL: 'https://db.test',
  SUPABASE_SERVICE_ROLE_KEY: 'sb_secret_test',
  TURNSTILE_SECRET_KEY: 'ts-secret',
  REPORT_HASH_SECRET: 'hash-secret',
  CRON_SECRET: 'cron',
  TELEGRAM_BOT_TOKEN: 'bot',
  TELEGRAM_WEBHOOK_SECRET: 'wh',
  GEMINI_API_KEY: 'gem'
};

export function createBackend() {
  lupakanTitik();
  const db = {
    flood_reports: [], flood_report_votes: [], rate_limit_events: [], uploaded_photos: [],
    report_flags: [], admin_audit_logs: [], telegram_subscriptions: [], telegram_pending_setup: [], admin_telegram_links: [],
    titik_rawan_dinamis: [], berita_dicek: [], titik_usulan: []
  };
  const log = { metode: [], telegram: [], gemini: [], deletedPhotos: [], rpc: [], api: [] };
  const usedTokens = new Set();
  let n = 0;
  let ip = '203.0.113.1';
  const state = { ip: (v) => { ip = v; }, bmkg: [], telegramOk: () => true,
    gemini: () => new Response(JSON.stringify({ candidates: [{ finishReason: 'STOP', content: { parts: [{ text: 'Ringkasan.' }] } }] })),
    cuaca: () => new Response('{}', { status: 429 }),
    gfs: () => new Response('{}', { status: 429 }) };
  const json = (x, status = 200) => new Response(JSON.stringify(x), { status });

  const matches = (params) => (row) =>
    [...params].every(([k, v]) => {
      if (['select', 'order', 'limit', 'on_conflict'].includes(k)) return true;
      const val = row[k];
      if (v === 'is.null') return val == null;
      if (v === 'not.is.null') return val != null;
      if (v.startsWith('eq.')) return String(val) === v.slice(3);
      if (v.startsWith('gte.')) return val >= v.slice(4);
      if (v.startsWith('gt.')) return val > v.slice(3);
      if (v.startsWith('lt.')) return typeof val === 'number' ? val < Number(v.slice(3)) : val < v.slice(3);
      if (v.startsWith('in.(')) return v.slice(4, -1).split(',').includes(String(val));
      throw new Error(`Filter tidak dikenal: ${k}=${v}`);
    });

  function rest(url, opts) {
    const table = url.pathname.split('/rest/v1/')[1];
    const method = opts.method || 'GET';
    const body = opts.body ? JSON.parse(opts.body) : null;
    if (table.startsWith('rpc/')) {
      log.rpc.push(table);
      return new Response(null, { status: 204 });
    }
    if (!db[table]) return json({ message: `tabel ${table} tidak ada` }, 404);
    const hit = matches(url.searchParams);
    const keep = new Set((url.searchParams.get('select') || '*').replace(/\w+\([^)]*\)/g, '').split(',').filter(Boolean));
    const pick = (r) => (keep.has('*') ? r : Object.fromEntries(Object.entries(r).filter(([k]) => keep.has(k))));
    if (method === 'GET') return json(db[table].filter(hit).map(pick));
    if (method === 'POST') {
      const rows = (Array.isArray(body) ? body : [body]).map((r) => ({
        id: `id-${++n}`, created_at: new Date().toISOString(), ...r
      }));
      const conflict = url.searchParams.get('on_conflict')?.split(',') ||
        (table === 'telegram_pending_setup' ? ['telegram_chat_id'] : null);
      if (conflict) {
        if (opts.headers.Prefer?.includes('ignore-duplicates')) {
          const segar = rows.filter((r) => !db[table].some((o) => conflict.every((c) => o[c] === r[c])));
          db[table].push(...segar.map((r) => (table === 'berita_dicek' ? { hasil: 'baru', percobaan: 0, ...r } : r)));
          return json([], 201);
        }
        // Seperti PostgREST: kolom lama yang tidak dikirim tetap dipertahankan
        rows.forEach((r, i) => {
          const lama = db[table].find((o) => conflict.every((c) => o[c] === r[c]));
          if (lama && ['admin_telegram_links', 'titik_usulan', 'titik_rawan_dinamis'].includes(table)) rows[i] = { ...lama, ...r };
        });
        db[table] = db[table].filter((o) => !rows.some((r) => conflict.every((c) => o[c] === r[c])));
      }
      db[table].push(...rows);
      return json(rows.map(pick), 201);
    }
    if (method === 'PATCH') {
      const rows = db[table].filter(hit);
      rows.forEach((r) => Object.assign(r, body));
      return json(rows.map(pick));
    }
    db[table] = db[table].filter((r) => !hit(r));
    return new Response(null, { status: 204 });
  }

  async function fetchMock(input, opts = {}) {
    const raw = typeof input === 'string' ? input : input.url || String(input);
    const url = new URL(raw, 'https://situs.test');
    if (url.hostname === 'challenges.cloudflare.com') {
      const token = new URLSearchParams(opts.body).get('response');
      const success = token.startsWith('ts-') && !usedTokens.has(token);
      usedTokens.add(token);
      return json({ success });
    }
    if (url.hostname === 'api.telegram.org') {
      const pesan = JSON.parse(opts.body);
      const metode = url.pathname.split('/').pop();
      if (metode === 'getMe') return json({ ok: true, result: { username: 'JingokBot' } });
      if (!state.telegramOk(pesan, metode)) return json({ ok: false }, 403);
      log.telegram.push(pesan);
      log.metode.push([metode, pesan]);
      return json({ ok: true });
    }
    if (url.hostname === 'generativelanguage.googleapis.com') {
      log.gemini.push(opts.body);
      return state.gemini();
    }
    if (url.hostname === 'api.open-meteo.com') return url.searchParams.has('models') ? state.gfs(url) : state.cuaca(url);
    if (url.hostname === 'db.test') {
      if (url.pathname.startsWith('/auth/v1/user')) {
        const who = opts.headers.Authorization;
        if (who === 'Bearer admin-jwt') return json({ id: 'adm', app_metadata: { role: 'admin' } });
        if (who === 'Bearer user-jwt') return json({ id: 'usr', app_metadata: {}, user_metadata: { role: 'admin' } });
        return json({}, 401);
      }
      if (url.pathname.startsWith('/storage/')) {
        if (opts.method === 'DELETE') log.deletedPhotos.push(url.pathname.split('/').pop());
        return json({});
      }
      return rest(url, opts);
    }
    if (url.hostname === 'situs.test' && url.pathname.startsWith('/api/')) {
      log.api.push(url.pathname);
      return call(url.pathname + url.search, opts);
    }
    if (state.luar) return state.luar(url, opts);
    return json({}, 503);
  }

  async function call(pathname, opts = {}) {
    const path = pathname.split('?')[0];
    const handler = {
      '/api/reports': reports, '/api/upload-photo': upload, '/api/archive': archive,
      '/api/admin-moderation': moderation, '/api/telegram-dispatch': dispatch, '/api/telegram-webhook': webhook, '/api/berita-banjir': berita
    }[path];
    if (path === '/api/bmkg') return json({ ok: true, status: 'ok', alerts: state.bmkg });
    if (!handler) return json({}, 404);
    const headers = new Headers(opts.headers || {});
    headers.set('CF-Connecting-IP', ip);
    let request;
    if (opts.body && typeof opts.body.get === 'function') {
      // FormData jsdom dan Node berbeda kelas, jadi diteruskan langsung
      request = { method: opts.method, headers, url: `https://situs.test${pathname}`, formData: async () => opts.body };
    } else {
      request = new Request(`https://situs.test${pathname}`, { method: opts.method || 'GET', headers, body: opts.body });
    }
    return handler({ request, env: opts.env || ENV });
  }

  return { db, log, state, fetchMock, call };
}

let tokenCounter = 0;
/** window.turnstile tiruan: tiap render memberi token baru, seperti widget asli. */
export function installTurnstile() {
  window.turnstile = {
    render: (el, o) => {
      const token = `ts-widget-${++tokenCounter}`;
      setTimeout(() => o.callback(token), 0);
      return token;
    },
    remove: () => {}
  };
}

export const PNG = Uint8Array.from(
  atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='),
  (c) => c.charCodeAt(0)
);
export const photoFile = () => ({ size: PNG.length, arrayBuffer: async () => PNG.slice().buffer });
