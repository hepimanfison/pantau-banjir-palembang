import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import App from '../src/App.jsx';
import ShareCardModal from '../src/components/ShareCardModal.jsx';
import ErrorBoundary from '../src/components/ErrorBoundary.jsx';

// Mock FloodMap (Leaflet DOM/canvas tidak tersedia penuh di jsdom)
vi.mock('../src/components/FloodMap', () => ({
  default: () => <div data-testid="mock-flood-map">Mock Map</div>
}));

const drawnCanvasTexts = [];

function mockCanvasContext() {
  const ctx = {
    createLinearGradient: () => ({ addColorStop: vi.fn() }),
    fillRect: vi.fn(),
    fillText: vi.fn((text) => {
      drawnCanvasTexts.push(String(text));
    }),
    measureText: (text) => ({ width: String(text).length * 10 }),
    beginPath: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    quadraticCurveTo: vi.fn(),
    closePath: vi.fn(),
    fill: vi.fn(),
    stroke: vi.fn(),
    set fillStyle(_) {},
    set strokeStyle(_) {},
    set lineWidth(_) {},
    set font(_) {}
  };
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(ctx);
  vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockReturnValue('data:image/png;base64,MOCK');
}

describe('JingokBanyu Menu & Modal Smoke Tests', () => {
  beforeEach(() => {
    drawnCanvasTexts.length = 0;
    mockCanvasContext();
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        ok: true,
        status: 'empty',
        alerts: [],
        source_url: 'https://www.bmkg.go.id/alerts/nowcast/id'
      })
    });
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('membuka semua 9 tombol menu utama tanpa crash (Hemat Data, Rute, Share, Notifikasi, Kesehatan, Arsip, Metode, Simulasi, Lapor)', () => {
    render(<App />);

    // 1. Rute
    fireEvent.click(screen.getByRole('button', { name: /Cek Koridor Rute/i }));
    expect(screen.getByText(/Cek Koridor Rute \(Asal → Tujuan\)/i)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Tutup Cek Koridor Rute/i }));

    // 2. Share
    fireEvent.click(screen.getByRole('button', { name: /Buat Kartu Ringkasan Siap Share/i }));
    expect(screen.getByText(/Kartu Ringkasan Siap Share/i)).toBeTruthy();
    fireEvent.keyDown(window, { key: 'Escape' });

    // 3. Notifikasi
    fireEvent.click(screen.getByRole('button', { name: /Notifikasi Banjir via Telegram/i }));
    expect(screen.getByText(/Notifikasi Banjir via Telegram/i)).toBeTruthy();
    fireEvent.keyDown(window, { key: 'Escape' });

    // 4. Kesehatan
    fireEvent.click(screen.getByRole('button', { name: /Panduan Kesehatan Pascabanjir/i }));
    expect(screen.getByText(/Panduan Kesehatan/i)).toBeTruthy();
    fireEvent.keyDown(window, { key: 'Escape' });

    // 5. Arsip
    fireEvent.click(screen.getByRole('button', { name: /Arsip Kejadian dan CSV Terbuka/i }));
    expect(screen.getByText(/Arsip Kejadian & Data Terbuka/i)).toBeTruthy();
    fireEvent.keyDown(window, { key: 'Escape' });

    // 6. Metode (Tentang & Metode)
    fireEvent.click(screen.getByRole('button', { name: /Tentang dan Metode/i }));
    expect(screen.getByText(/Status Proyek Independen/i)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Tutup halaman Tentang dan Metode/i }));

    // 7. Simulasi
    fireEvent.click(screen.getByRole('button', { name: /Buka Mode Simulasi Hujan/i }));
    expect(screen.getAllByText(/MODE SIMULASI/i).length).toBeGreaterThan(0);
    fireEvent.click(screen.getAllByRole('button', { name: /Kembali ke kondisi terkini/i })[0]);

    // 8. Lapor
    fireEvent.click(screen.getByRole('button', { name: /Lapor Banjir/i }));
    expect(screen.getByText(/Kirim Laporan Banjir Warga/i)).toBeTruthy();
    fireEvent.keyDown(window, { key: 'Escape' });

    // 9. Hemat Data
    fireEvent.click(screen.getByRole('button', { name: /Aktifkan Mode Hemat Data/i }));
    expect(screen.getByText(/Mode Hemat Data \(Tanpa Peta\)/i)).toBeTruthy();
  });

  it('ShareCardModal tampil dengan wilayah dan "Berlaku sampai {jam} WIB" saat ada peringatan BMKG aktif', () => {
    const futureExpiry = new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString();
    const pastExpiry = new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString();

    render(
      <ShareCardModal
        isOpen
        onClose={vi.fn()}
        weatherAlert={{ shortLabel: 'Potensi Hujan Sedang' }}
        reports={[]}
        weather={{
          source: 'live',
          todayMm: 28.3,
          bmkgAlerts: [
            {
              title: 'Peringatan Lama Sudah Habis',
              areaDesc: 'Ilir Barat I',
              expires: pastExpiry
            },
            {
              title: 'Hujan Lebat disertai Petir di Sumatera Selatan',
              areaDesc: 'Pemulutan, Rambutan, Jejawi',
              expires: futureExpiry
            }
          ]
        }}
      />
    );

    expect(drawnCanvasTexts.some((t) => t.includes('SEKITAR PALEMBANG'))).toBe(true);
    expect(drawnCanvasTexts.some((t) => /Berlaku sampai \d{1,2} [A-Za-z]+, \d{2}\.\d{2} WIB/.test(t))).toBe(true);
    expect(drawnCanvasTexts.some((t) => t.includes('Pemulutan'))).toBe(true);
    expect(drawnCanvasTexts.some((t) => t.includes('Peringatan Lama Sudah Habis'))).toBe(false);
  });

  it('ShareCardModal tampil normal tanpa crash saat tidak ada peringatan BMKG', () => {
    render(
      <ShareCardModal
        isOpen
        onClose={vi.fn()}
        weatherAlert={{ shortLabel: 'Prakiraan Ringan' }}
        reports={[]}
        weather={{
          source: 'live',
          todayMm: 0.2,
          bmkgAlerts: []
        }}
      />
    );

    expect(drawnCanvasTexts.some((t) => t.includes('PERINGATAN DINI BMKG'))).toBe(true);
    expect(drawnCanvasTexts.some((t) => t.includes('Tidak ada peringatan dini BMKG aktif'))).toBe(true);
  });

  it('ErrorBoundary menangkap error komponen dan menampilkan tombol Coba lagi', () => {
    const spyErr = vi.spyOn(console, 'error').mockImplementation(() => {});
    function BrokenChild() {
      throw new Error('Simulasi crash komponen');
    }

    render(
      <ErrorBoundary inline label="Komponen Uji">
        <BrokenChild />
      </ErrorBoundary>
    );

    expect(screen.getByText(/Komponen Uji gagal ditampilkan/i)).toBeTruthy();
    expect(screen.getByRole('button', { name: /Coba lagi/i })).toBeTruthy();
    spyErr.mockRestore();
  });
});
