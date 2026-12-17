import React from 'react';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createBackend } from './helpers/mockBackend.js';
import { periksaHasilAi, saringRss, SUMBER_RSS } from '../src/lib/berita.js';
import { ID_BERKATA_KUNCI, kenaliTitik } from '../src/lib/kenaliTitik.js';
import { gabungTitik, HISTORICAL_HOTSPOTS, lupakanTitik, teksSumber } from '../src/lib/titikRawan.js';

// jsdom tidak punya kanvas, jadi peta diganti penanda versinya; peta asli dicek di browser
vi.mock('../src/components/FloodMap', () => ({ default: ({ versiTitik }) => <div>peta-v{versiTitik}</div> }));

const BOS = 500;
const kini = new Date('2026-12-17T21:00:00+07:00');
let b; let halaman; let peta; let ai; let aiKirim;
const item = (judul, url, x = '', tgl = 'Thu, 17 Dec 2026 10:00:00 +0700') =>
  `<item><title><![CDATA[${judul}]]></title><link>${url}</link><description>${x}</description><pubDate>${tgl}</pubDate></item>`;
const U = 'https://www.detik.com/sumbagsel/berita/banjir-palembang/';
const p = (t) => `<html><p>${t}</p></html>`;
const ISI = 'Hujan deras membuat Jalan Macan Kumbang di Palembang tergenang setinggi lutut orang dewasa. Genangan juga terlihat di Jalan Pipa Reja.';
const jalan = (secret = 'cron') =>
  b.call('/api/berita-banjir', { method: 'POST', headers: { Authorization: `Bearer ${secret}` } });
const hasil = async () => (await jalan()).json();
const bot = (u) => b.call('/api/telegram-webhook', {
  method: 'POST', headers: { 'X-Telegram-Bot-Api-Secret-Token': 'wh' }, body: JSON.stringify(u)
});
const ketuk = (aksi, id, dari = BOS, chat = dari) => bot({
  callback_query: { id: 'q', data: `ttk:${aksi}:${id}`, from: { id: dari }, message: { message_id: 9, chat: { id: chat }, text: 'x' } }
});
const kirimLokasi = (lat, lng, dari = BOS) =>
  bot({ message: { chat: { id: dari }, from: { id: dari, first_name: 'A' }, location: { latitude: lat, longitude: lng } } });
const pesan = (m) => b.log.metode.filter(([x]) => x === m).map(([, y]) => y);
const tambahan = () => HISTORICAL_HOTSPOTS.filter((h) => h.dinamis);

beforeEach(() => {
  b = createBackend();
  b.db.admin_telegram_links.push({ user_id: 'adm', chat_id: BOS });
  halaman = { [U]: p(ISI) };
  b.rss = item('Banjir Palembang, Jalan Macan Kumbang tergenang', U);
  peta = [{ lat: '-2.9700', lon: '104.7250' }];
  ai = { jenis: 'kejadian', tanggal: '2026-12-17', lokasi: [{ nama: 'Jalan Macan Kumbang', kedalaman: 'lutut orang dewasa' }, { nama: 'Jalan Pipa Reja', kedalaman: null }] };
  aiKirim = () => new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(ai) }] } }] }));
  b.state.gemini = () => aiKirim();
  b.state.luar = (url) => {
    if (url.href === 'https://www.detik.com/sumbagsel/rss') return new Response(`<rss>${b.rss}</rss>`);
    if (url.hostname === 'nominatim.openstreetmap.org') return new Response(JSON.stringify(peta));
    if (halaman[url.href]) return new Response(halaman[url.href]);
    return new Response('', { status: 503 });
  };
  b.jaringan = vi.fn(b.fetchMock);
  vi.stubGlobal('fetch', b.jaringan);
  vi.useFakeTimers({ toFake: ['Date'], now: kini });
  vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => { cleanup(); lupakanTitik(); vi.useRealTimers(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe('Mengenali titik yang sudah ada', () => {
  it('semua titik awal punya kata kunci dan mengenali namanya sendiri', () => {
    expect([...ID_BERKATA_KUNCI].sort()).toEqual(HISTORICAL_HOTSPOTS.map((h) => h.id).sort());
    for (const h of HISTORICAL_HOTSPOTS) expect(kenaliTitik(h.name).ids, h.name).toContain(h.id);
  });
  it('12 titik BPBD 17 Des 2026 semuanya dikenal', () => {
    for (const n of ['Kawasan Polda dan Universitas Indo Global Mandiri (UIGM)', 'Jalan Siti Fatimah', 'Jalan Bay Salim', 'Jalan Mayor Ruslan',
      'Jalan Siti Khadija', 'Jalan Angkatan 45', 'Jalan Kapten A. Rivai', 'Kawasan Kambang Iwak', 'Kawasan Damri', 'Asrama Haji',
      'Jalan H. Abdul Rozak', 'Kawasan SMK Negeri 2 Palembang']) expect(kenaliTitik(n).ids, n).toBeTruthy();
  });
  it('nama mirip tidak tertukar, ruas panjang dianggap umum', () => {
    expect(kenaliTitik('Jalan Bay Salim Batubara').ids).toEqual(['hs-bay-salim']);
    expect(kenaliTitik('Kilometer 5').ids).toEqual(['hs-burlian-palimo']);
    expect(kenaliTitik('Kilometer 12')).toEqual({});
    expect(kenaliTitik('Jalan Kolonel H. Burlian')).toEqual({ umum: true });
    expect(kenaliTitik('Jalan Jenderal Sudirman')).toEqual({});
    expect(kenaliTitik('Jalan Macan Kumbang')).toEqual({});
  });
});

describe('Membaca berita', () => {
  it('hanya jadwal yang boleh menjalankan', async () => {
    expect((await jalan('salah')).status).toBe(401);
  });
  it('RSS: hanya berita banjir dari domain medianya', () => {
    const s = SUMBER_RSS[1];
    const x = saringRss(item('Harga emas naik', U) + item('Banjir', 'https://jahat.test/a') + item('Banjir', 'javascript:alert(1)') +
      item('Banjir &amp; macet', `${U}?utm=1`), s);
    expect(x).toEqual([{ url: U, judul: 'Banjir & macet', media: 'detikSumbagsel', terbit: '2026-12-17' }]);
  });
  it('sumber nasional: hanya yang menyebut Palembang', () => {
    const n = SUMBER_RSS.find((s) => s.nasional);
    const u = `https://${n.host}/nasional/1`;
    expect(saringRss(item('Banjir Jakarta', u), n)).toHaveLength(0);
    expect(saringRss(item('Banjir Palembang', u), n)).toHaveLength(1);
  });
  it('berita non-Palembang tidak menghabiskan jatah; AI tetap paling banyak 2 berita per jalan', async () => {
    b.rss = '';
    for (let i = 0; i < 4; i += 1) {
      const url = `${U}${i}`;
      halaman[url] = i < 2 ? p('Banjir merendam tiga desa di Kabupaten Musi Rawas Utara.') : p(ISI);
      b.rss += item(`Banjir ${i}`, url);
    }
    expect(await hasil()).toMatchObject({ berita: 4, ai: 2 });
  });
  it('titik lama diperbarui otomatis, titik baru hanya jadi usulan ke pengelola', async () => {
    const r = await hasil();
    expect(r).toMatchObject({ ok: true, berita: 1, kabar: 1, usulan: 1, terkirim: 1, gagal: [] });
    expect(b.db.titik_rawan_dinamis).toEqual([expect.objectContaining({ id: 'hs-pipa-reja', jenis: 'kabar', tanggal: '2026-12-17', url: U })]);
    const [m] = pesan('sendMessage');
    expect(m.chat_id).toBe(BOS);
    expect(m.text).toContain('Jalan Macan Kumbang');
    expect(m.text).toContain(U);
    expect(tambahan()).toHaveLength(0);
  });
  it('berita yang sama tidak diproses atau dikirim dua kali', async () => {
    await hasil(); await hasil();
    expect(b.log.gemini).toHaveLength(1);
    expect(pesan('sendMessage')).toHaveLength(1);
  });
  it('lokasi karangan AI dan tanggal aneh dibuang', () => {
    const berita = { judul: 'x', terbit: '2026-12-17' };
    const r = periksaHasilAi({ jenis: 'kejadian', tanggal: '2020-01-01', lokasi: [{ nama: 'Jalan Karangan' }, { nama: 'Jalan Pipa Reja', kedalaman: '3 meter' }, { nama: 'Palembang' }, {}] }, berita, ISI);
    expect(r).toEqual({ jenis: 'kejadian', tanggal: '2026-12-17', lokasi: [{ nama: 'Jalan Pipa Reja', kedalaman: null }] });
    expect(periksaHasilAi({ jenis: 'lain', lokasi: [{ nama: 'Jalan Pipa Reja' }] }, berita, ISI).lokasi).toEqual([]);
    expect(periksaHasilAi(null, berita, ISI).lokasi).toEqual([]);
  });
  it('daftar lokasi rawan tidak dianggap genangan baru di titik lama', async () => {
    ai.jenis = 'daftar';
    expect(await hasil()).toMatchObject({ kabar: 0, usulan: 1 });
  });
  it('berita luar Palembang tidak dikirim ke AI', async () => {
    halaman[U] = p('Banjir merendam ratusan rumah di Kabupaten Musi Rawas Utara sejak pagi hari.');
    b.rss = item('Banjir Muratara', U);
    await hasil();
    expect(b.log.gemini).toHaveLength(0);
  });
  it('AI gagal: dicoba lagi maksimal 12 kali', async () => {
    aiKirim = () => new Response('', { status: 429 });
    for (let i = 0; i < 14; i += 1) await hasil();
    expect(b.log.gemini).toHaveLength(12);
    expect(b.db.berita_dicek[0].hasil).toBe('gagal');
  });
  it('lebih dari 4 titik baru: sisanya dilanjutkan di jalan berikutnya, tanpa melewati batas 50 panggilan', async () => {
    const nama = ['Satu', 'Dua', 'Tiga', 'Empat', 'Lima', 'Enam', 'Tujuh'].map((n) => `Jalan Uji ${n}`);
    halaman[U] = p(`Banjir di Palembang merendam ${nama.join(', ')}.`);
    ai.lokasi = nama.map((n) => ({ nama: n }));
    const sebelum = b.jaringan.mock.calls.length;
    expect(await hasil()).toMatchObject({ usulan: 4, terkirim: 4 });
    expect(b.jaringan.mock.calls.length - sebelum).toBeLessThan(45);
    expect(await hasil()).toMatchObject({ usulan: 3, terkirim: 3 });
    expect(b.db.berita_dicek[0].hasil).toBe('kejadian');
  }, 15000);
  it('semua RSS mati: tetap selesai tanpa mengubah apa pun', async () => {
    b.state.luar = () => new Response('', { status: 500 });
    expect(await hasil()).toMatchObject({ ok: true, berita: 0, usulan: 0 });
  });
});

describe('Keputusan pengelola', () => {
  const usulan = async () => { await hasil(); return b.db.titik_usulan[0].id; };
  it('Tambahkan: masuk ke daftar yang dipakai bot; Batalkan: keluar lagi', async () => {
    const id = await usulan();
    await ketuk('tambah', id);
    expect(tambahan()).toEqual([expect.objectContaining({ name: 'Jalan Macan Kumbang', lat: -2.97, lng: 104.725 })]);
    expect(teksSumber(tambahan()[0])).toBe('Diberitakan tergenang 17 Des 2026 (detikSumbagsel)');
    expect(HISTORICAL_HOTSPOTS).toHaveLength(27);
    expect(b.db.admin_audit_logs[0]).toMatchObject({ actor_id: 'adm', action: 'titik_tambah_telegram' });
    await ketuk('batal', id);
    expect(HISTORICAL_HOTSPOTS).toHaveLength(26);
  });
  it('titik yang sudah ditambahkan dikenali di berita berikutnya', async () => {
    await ketuk('tambah', await usulan());
    const U2 = 'https://www.detik.com/sumbagsel/berita/kedua/';
    vi.setSystemTime(new Date(+kini + 86400000));
    halaman[U2] = p(ISI); ai.tanggal = '2026-12-18'; ai.lokasi.length = 1;
    b.rss = item('Banjir lagi', U2, 'Palembang', 'Fri, 18 Dec 2026 10:00:00 +0700');
    expect(await hasil()).toMatchObject({ kabar: 1, usulan: 0 });
    expect(b.db.titik_rawan_dinamis.find((t) => t.jenis === 'baru')).toMatchObject({ tanggal: '2026-12-18', nama: 'Jalan Macan Kumbang' });
  });
  it('Abaikan: tidak diajukan lagi selama 60 hari', async () => {
    await ketuk('abaikan', await usulan());
    b.db.berita_dicek.length = 0;
    expect(await hasil()).toMatchObject({ usulan: 0, terkirim: 0 });
    expect(tambahan()).toHaveLength(0);
  });
  it('Ubah lokasi: pin dari pengelola dipakai, dan bukan dianggap pendaftaran', async () => {
    const id = await usulan();
    await ketuk('geser', id);
    await kirimLokasi(-2.9555, 104.7111);
    expect(b.db.telegram_pending_setup).toHaveLength(0);
    await ketuk('tambah', id);
    expect(tambahan()[0]).toMatchObject({ lat: -2.9555, lng: 104.7111 });
  });
  it('lokasi warga lain, atau setelah 10 menit, tidak mengubah usulan', async () => {
    const id = await usulan();
    await ketuk('geser', id);
    await kirimLokasi(-2.9, 104.7, 77);
    vi.setSystemTime(new Date(+kini + 11 * 60000));
    await kirimLokasi(-2.9, 104.7);
    expect(b.db.titik_usulan[0].latitude).toBe(-2.97);
  });
  it('tanpa koordinat: tidak bisa ditambahkan sebelum lokasinya ditentukan', async () => {
    peta = [];
    const id = await usulan();
    expect(pesan('sendMessage')[0].reply_markup.inline_keyboard.flat().map((t) => t.callback_data.split(':')[1])).toEqual(['geser', 'abaikan']);
    expect(pesan('sendMessage')[0].text).toContain('query=Jalan%20Macan%20Kumbang%2C%20Palembang');
    await ketuk('tambah', id);
    expect(tambahan()).toHaveLength(0);
  });
  it('orang lain dan grup tidak bisa memutuskan', async () => {
    const id = await usulan();
    await ketuk('tambah', id, 999); await ketuk('tambah', id, BOS, -100); await ketuk('tambah', id, 999, BOS);
    expect(tambahan()).toHaveLength(0);
    expect(b.db.admin_audit_logs).toHaveLength(0);
  });
});

it('lokasi yang dilaporkan warga di 3 hari berbeda diusulkan; 2 hari tidak', async () => {
  b.rss = '';
  const lapor = (hari, lat) => b.db.flood_reports.push({
    id: `${hari}${lat}`, status: 'active', location_name: 'Gang Uji', latitude: lat, longitude: 104.79, created_at: new Date(+kini - hari * 86400000).toISOString()
  });
  [0, 1].forEach((h) => lapor(h, -3.02));
  [0, 1, 2].forEach((h) => lapor(h, -3.05));
  expect(await hasil()).toMatchObject({ usulan: 1 });
  expect(b.db.titik_usulan[0]).toMatchObject({ sifat: 'warga', latitude: -3.05 });
});

describe('Cadangan', () => {
  it('database mati atau isinya rusak: 26 titik awal tetap ada', () => {
    gabungTitik(null);
    expect(HISTORICAL_HOTSPOTS).toHaveLength(26);
    gabungTitik([{ id: 'a', jenis: 'baru', nama: 'X', media: 'm', tanggal: '2026-12-17', latitude: 0, longitude: 0 }, {}, null]);
    expect(HISTORICAL_HOTSPOTS).toHaveLength(26);
  });
  it('kabar lama tidak menimpa kabar yang lebih baru, dan tautan aneh dibuang', () => {
    const k = (tanggal, url) => ({ id: 'hs-pipa-reja', jenis: 'kabar', media: 'M', tanggal, url });
    const pr = () => HISTORICAL_HOTSPOTS.find((h) => h.id === 'hs-pipa-reja').sumber;
    gabungTitik([k('2026-01-01', 'https://a.test')]);
    expect(pr().media).toBe('detikcom');
    gabungTitik([k('2026-12-17', 'javascript:alert(1)')]);
    expect(pr()).toMatchObject({ media: 'M', url: null });
  });
  it('peta memuat titik baru tanpa memuat ulang halaman', async () => {
    vi.useRealTimers();
    const { default: App } = await import('../src/App.jsx');
    const { DataService } = await import('../src/lib/dataService.js');
    vi.spyOn(DataService, 'fetchTitikDinamis').mockResolvedValue([
      { id: 'tt-1', jenis: 'baru', nama: 'Jalan Macan Kumbang', latitude: -2.97, longitude: 104.725, sifat: 'kejadian', media: 'M', url: U, tanggal: '2026-12-17' }
    ]);
    render(<App />);
    expect((await screen.findAllByText(/27 Titik Rawan/)).length).toBeGreaterThan(0);
    expect(screen.getByText('peta-v1')).toBeTruthy();
  });
});
