import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createBackend } from './helpers/mockBackend.js';

let b;
const cron = async () => (await b.call('/api/telegram-dispatch', {
  method: 'POST', body: '{}', headers: { Authorization: 'Bearer cron' }
})).json();
// Bentuk data asli BMKG: link infografis SAMA untuk semua peringatan di hari yang sama
const alert = (no, x = {}) => ({
  link: 'https://nowcasting.bmkg.go.id/infografis/CSS/2026/12/16/infografis.jpg',
  detail_xml_url: `https://www.bmkg.go.id/alerts/nowcast/id/CSS20261216${no}_alert.xml`,
  title: 'Hujan Lebat disertai Petir di Sumatera Selatan', description: 'khususnya di GANDUS, Palembang',
  areaDesc: 'Kota Palembang', affects_palembang: true, pubDate: 'Wed, 16 Dec 2026 18:00:00 +0700',
  effective: '2026-12-16T18:30:00+07:00', expires: '2026-12-16T20:30:00+07:00', ...x
});
const langganan = (id, chat, x = {}) => b.db.telegram_subscriptions.push({
  id, telegram_chat_id: chat, label: 'Rumah', latitude: -2.97, longitude: 104.77, radius_km: 2,
  notify_reports: true, notify_bmkg: true, is_paused: false, bmkg_sent: [], ...x
});

beforeEach(() => {
  b = createBackend();
  vi.stubGlobal('fetch', b.fetchMock);
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-16T18:37:00+07:00') });
  vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe('Peringatan BMKG sekali per pelanggan', () => {
  it('tidak diulang walau sudah lewat 2 jam, dan memuat masa berlaku', async () => {
    langganan('s1', 7); langganan('s2', 8);
    b.state.bmkg = [alert('007')];
    expect((await cron()).sent).toBe(2);
    expect(b.log.telegram[0].text).toMatch(/Berlaku: 18[.:]30–20[.:]30 WIB/);
    for (const jam of ['18:52', '20:40', '23:00']) {
      vi.setSystemTime(new Date(`2026-12-16T${jam}:00+07:00`));
      expect((await cron()).sent).toBe(0);
    }
  });

  it('peringatan baru di hari yang sama TETAP terkirim, walau link infografisnya sama', async () => {
    langganan('s1', 7);
    b.state.bmkg = [alert('007')];
    await cron();
    b.state.bmkg = [alert('008'), alert('007')];
    expect((await cron()).sent).toBe(1);
    b.state.bmkg = [alert('007'), alert('008')]; // urutan berubah
    expect((await cron()).sent).toBe(0);
  });

  it('masa berlaku diperpanjang: kirim lagi. Detail CAP gagal diambil: tidak dianggap baru', async () => {
    langganan('s1', 7);
    b.state.bmkg = [alert('007')];
    await cron();
    b.state.bmkg = [alert('007', { detail_xml_url: undefined, link: 'https://www.bmkg.go.id/alerts/nowcast/id/CSS20261216007_alert.xml', expires: null })];
    expect((await cron()).sent).toBe(0);
    b.state.bmkg = [alert('007', { expires: '2026-12-16T22:00:00+07:00' })];
    expect((await cron()).sent).toBe(1);
  });

  it('satu akun dengan beberapa lokasi menerima satu pesan', async () => {
    langganan('s1', 7); langganan('s2', 7, { label: 'Kantor' });
    b.state.bmkg = [alert('007')];
    expect((await cron()).sent).toBe(1);
    expect((await cron()).sent).toBe(0);
  });

  it('gagal kirim ke satu orang: dicoba lagi nanti, orang lain tetap menerima', async () => {
    langganan('s1', 7); langganan('s2', 8);
    b.state.bmkg = [alert('007')];
    b.state.telegramOk = (p) => p.chat_id !== 7;
    expect(await cron()).toMatchObject({ sent: 1, failed: 1 });
    b.state.telegramOk = () => true;
    expect((await cron()).sent).toBe(1);
    expect(b.log.telegram.map((p) => p.chat_id)).toEqual([8, 7]);
  });

  it('laporan warga dan BMKG tidak saling menghalangi', async () => {
    langganan('s1', 7);
    const now = new Date().toISOString();
    for (const n of [1, 2, 3]) b.db.flood_reports.push({ id: `r${n}`, status: 'active', created_at: now, latitude: -2.97, longitude: 104.77, reporter_hash: `h${n}`, ip_hash: `ip${n}` });
    b.state.bmkg = [alert('007')];
    expect((await cron()).sent).toBe(2);
    expect((await cron()).sent).toBe(0);
  });

  it('kolom belum ada atau notifikasi BMKG dimatikan: tidak mengirim', async () => {
    langganan('s1', 7, { bmkg_sent: undefined }); langganan('s2', 8, { notify_bmkg: false });
    b.state.bmkg = [alert('007')];
    expect((await cron()).sent).toBe(0);
  });
});
