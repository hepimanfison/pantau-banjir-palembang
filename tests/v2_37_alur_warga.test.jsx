import React from 'react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor, within } from '@testing-library/react';
import { createBackend, installTurnstile, photoFile } from './helpers/mockBackend.js';

vi.hoisted(() => {
  import.meta.env.VITE_SUPABASE_URL = 'https://db.test';
  import.meta.env.VITE_SUPABASE_ANON_KEY = 'anon';
  import.meta.env.VITE_TURNSTILE_SITE_KEY = 'site-key';
});
vi.mock('../src/components/FloodMap', () => ({ default: () => <div>Peta</div> }));
vi.mock('../src/lib/imageCompress', () => ({
  compressImageFile: async () => ({ blob: new Blob(['x']), dataUrl: 'data:image/png;base64,eA==' })
}));
let publicRows = () => [];
vi.mock('@supabase/supabase-js', () => ({
  createClient: () => {
    const query = (table) => {
      const q = { select: () => q, in: () => q, order: () => q, then: (ok, no) => Promise.resolve({ data: table === 'flood_reports' ? publicRows() : [], error: null }).then(ok, no) };
      return q;
    };
    const channel = { on: () => channel, subscribe: () => channel };
    return {
      from: query, channel: () => channel, removeChannel: () => {},
      auth: {
        getSession: async () => ({ data: { session: { access_token: 'admin-jwt' } } }),
        signInWithPassword: async () => ({ data: { session: { user: { email: 'a@b.c' } } }, error: null }),
        signOut: async () => {}
      }
    };
  }
}));

import App from '../src/App.jsx';

let b;
const setOnline = (v) => {
  Object.defineProperty(navigator, 'onLine', { value: v, configurable: true });
  fireEvent(window, new Event(v ? 'online' : 'offline'));
};
const sendBtn = () => screen.getByRole('button', { name: /^(Kirim Laporan|Coba Kirim Lagi|Menunggu verifikasi)$/ });

async function fillForm({ photo = false } = {}) {
  fireEvent.click(screen.getAllByRole('button', { name: /Lapor Banjir/ })[0]);
  fireEvent.change(screen.getByLabelText('Latitude lokasi'), { target: { value: '-2.97' } });
  fireEvent.change(screen.getByLabelText('Longitude lokasi'), { target: { value: '104.77' } });
  fireEvent.change(screen.getByLabelText(/Nama Lokasi/), { target: { value: 'Simpang Uji' } });
  fireEvent.click(screen.getByRole('button', { name: /^Sebetis/ }));
  if (photo) {
    fireEvent.change(screen.getByLabelText(/Unggah Foto/), { target: { files: [new File(['x'], 'a.png')] } });
    await screen.findByAltText('Pratinjau foto laporan');
  }
}

beforeEach(() => {
  localStorage.clear();
  Object.defineProperty(navigator, 'onLine', { value: true, configurable: true });
  b = createBackend();
  publicRows = () => b.db.flood_reports.filter((r) => r.status !== 'hidden');
  installTurnstile();
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
  // FormData jsdom hanya menerima Blob jsdom; isi gambar asli disisipkan saat dibaca server
  vi.stubGlobal('fetch', async (u, o = {}) => {
    if (String(u) === '/api/upload-photo') {
      const fd = o.body;
      return b.fetchMock(u, { ...o, body: { get: (k) => (k === 'file' ? photoFile() : fd.get(k)) } });
    }
    return b.fetchMock(u, o);
  });
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('Warga mengirim laporan dari form sampai tersimpan', () => {
  it('tanpa foto', async () => {
    render(<App />);
    await fillForm();
    await waitFor(() => expect(sendBtn().disabled).toBe(false));
    fireEvent.click(sendBtn());
    await waitFor(() => expect(b.db.flood_reports).toHaveLength(1));
    await waitFor(() => expect(screen.queryByText('Kirim Laporan Banjir Warga')).toBeNull());
  });

  it('dengan foto, memakai satu verifikasi', async () => {
    render(<App />);
    await fillForm({ photo: true });
    await waitFor(() => expect(sendBtn().disabled).toBe(false));
    fireEvent.click(sendBtn());
    await waitFor(() => expect(b.db.flood_reports).toHaveLength(1));
    expect(b.db.uploaded_photos[0].used_by_report_id).toBe(b.db.flood_reports[0].id);
    expect(b.db.flood_reports[0].photo_url).toBe('');
  });

  it('tombol kirim terkunci selama Turnstile belum selesai', async () => {
    window.turnstile.render = () => 'menunggu';
    render(<App />);
    await fillForm();
    expect(sendBtn().disabled).toBe(true);
  });

  it('memilih titik di peta tidak mengulang verifikasi dari awal', async () => {
    const asli = window.turnstile.render;
    let jumlah = 0;
    window.turnstile.render = (el, o) => { jumlah += 1; return asli(el, o); };
    render(<App />);
    await fillForm();
    const sebelum = jumlah;
    fireEvent.click(screen.getByRole('button', { name: /Pilih.*Peta/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Batal' }));
    expect(screen.getByLabelText(/Nama Lokasi/).value).toBe('Simpang Uji');
    await waitFor(() => expect(sendBtn().disabled).toBe(false));
    expect(sebelum).toBe(1);
    expect(jumlah).toBe(1);
  });

  it('setelah gagal, isi form tetap ada dan percobaan kedua memakai token baru', async () => {
    const real = window.turnstile.render;
    let first = true;
    window.turnstile.render = (el, o) => {
      if (!first) return real(el, o);
      first = false;
      setTimeout(() => o.callback('token-rusak'), 0);
      return 'w1';
    };
    render(<App />);
    await fillForm();
    await waitFor(() => expect(sendBtn().disabled).toBe(false));
    fireEvent.click(sendBtn());
    await screen.findByRole('button', { name: 'Coba Kirim Lagi' });
    expect(screen.getByLabelText(/Nama Lokasi/).value).toBe('Simpang Uji');
    await waitFor(() => expect(sendBtn().disabled).toBe(false));
    fireEvent.click(sendBtn());
    await waitFor(() => expect(b.db.flood_reports).toHaveLength(1));
  });

  it('antrean offline tidak menyimpan token dan dikirim setelah verifikasi ulang', async () => {
    render(<App />);
    setOnline(false);
    await fillForm({ photo: true });
    expect(sendBtn().disabled).toBe(false);
    fireEvent.click(sendBtn());
    await waitFor(() => expect(localStorage.getItem('palembang_c7_offline_queue_v1')).toContain('Simpang Uji'));
    expect(localStorage.getItem('palembang_c7_offline_queue_v1')).not.toMatch(/turnstile|ts-/i);
    expect(b.db.flood_reports).toHaveLength(0);

    setOnline(true);
    const dialog = await screen.findByRole('dialog', { name: 'Kirim laporan tersimpan' });
    expect(b.db.flood_reports).toHaveLength(0); // tidak terkirim sendiri
    const go = within(dialog).getByRole('button', { name: /Masih banjir, kirim/ });
    await waitFor(() => expect(go.disabled).toBe(false));
    fireEvent.click(go);
    await waitFor(() => expect(b.db.flood_reports).toHaveLength(1));
    await waitFor(() => expect(JSON.parse(localStorage.getItem('palembang_c7_offline_queue_v1'))).toHaveLength(0));
  });
});

describe('Pengelola', () => {
  it('menyembunyikan laporan tanpa error, status tetap hidden', async () => {
    b.db.flood_reports.push({
      id: 'r1', created_at: new Date().toISOString(), expires_at: new Date(Date.now() + 3.6e6).toISOString(),
      location_name: 'Simpang Iseng', latitude: -2.97, longitude: 104.77, severity: 'medium', water_depth_cm: 30,
      description: '', photo_url: '', status: 'active', is_verified: false, still_flooded_count: 1, receded_count: 0, in_risk_zone: false
    });
    render(<App />);
    fireEvent.click(screen.getAllByRole('button', { name: /Masuk Pengelola/ })[0]);
    const pass = document.querySelector('input[type="password"]');
    const form = pass.closest('form');
    form.querySelectorAll('input').forEach((i) => fireEvent.change(i, { target: { value: i.type === 'email' ? 'a@b.c' : 'rahasia' } }));
    fireEvent.submit(form);
    const row = (await screen.findByText('Tabel Moderasi Laporan Banjir')).closest('div.bg-white');
    fireEvent.click(await within(row).findByRole('button', { name: 'Sembunyikan' }));
    await waitFor(() => expect(b.db.admin_audit_logs.map((l) => l.action)).toEqual(['report_hide']));
    expect(b.db.flood_reports[0].status).toBe('hidden');
    await screen.findByText(/Laporan disembunyikan dan dicatat/);
    await screen.findByRole('button', { name: 'Tampilkan lagi' });
  });
});
