import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import React from 'react';
import { render, screen, cleanup } from '@testing-library/react';
import FloodMap, { pasangPetaDasar } from '../src/components/FloodMap.jsx';

// jsdom tidak punya createSVGRect, padahal Leaflet memakainya untuk mengecek dukungan SVG saat dimuat
vi.hoisted(() => {
  window.SVGSVGElement.prototype.createSVGRect = () => ({});
});

const layer = () => {
  const h = {};
  return {
    on: (e, f) => { h[e] = f; }, off: (e) => { delete h[e]; },
    fire: (e) => h[e]?.(), addTo: vi.fn(), bringToBack: vi.fn()
  };
};
let map; let a; let b; let status;
beforeEach(() => {
  vi.useFakeTimers();
  map = { removeLayer: vi.fn() }; a = layer(); b = layer(); status = [];
});
afterEach(() => vi.useRealTimers());
const mulai = () => pasangPetaDasar(map, [a, b], (s) => status.push(s), 7000);

describe('Cadangan peta dasar', () => {
  it('peta utama jalan: tidak pindah', () => {
    mulai(); a.fire('tileload'); vi.advanceTimersByTime(60000);
    expect(status).toEqual(['ok']); expect(b.addTo).not.toHaveBeenCalled();
  });
  it('tidak ada gambar sama sekali: pindah ke cadangan', () => {
    mulai(); vi.advanceTimersByTime(7000);
    expect(map.removeLayer).toHaveBeenCalledWith(a); expect(b.addTo).toHaveBeenCalled();
    b.fire('tileload'); expect(status).toEqual(['cadangan']);
  });
  it('gagal berkali-kali: pindah tanpa menunggu batas waktu', () => {
    mulai(); for (let i = 0; i < 4; i++) a.fire('tileerror');
    expect(b.addTo).toHaveBeenCalled();
  });
  it('dua-duanya gagal: pesan muncul, lalu hilang saat koneksi pulih', () => {
    mulai(); vi.advanceTimersByTime(14000);
    expect(status).toEqual(['gagal']);
    b.fire('tileload'); expect(status).toEqual(['gagal', 'cadangan']);
  });
  it('dilepas sebelum selesai: tidak ada timer tersisa', () => {
    mulai()(); vi.advanceTimersByTime(60000);
    expect(status).toEqual([]); expect(b.addTo).not.toHaveBeenCalled();
  });
});

describe('Mode pilih titik di peta', () => {
  afterEach(cleanup);
  it('kelas Leaflet tidak terhapus (kalau hilang, layar peta kosong)', () => {
    vi.useRealTimers();
    const props = {
      reports: [], riskLayers: [], layerVisibility: {}, basemap: 'osm', onMapPick: () => {}, onSelectReport: () => {}
    };
    const { rerender } = render(<FloodMap {...props} isPickMode={false} />);
    const peta = screen.getByLabelText('Peta Pemantauan Banjir Kota Palembang');
    const punya = (k) => peta.classList.contains(k);
    expect(punya('leaflet-container')).toBe(true);
    rerender(<FloodMap {...props} isPickMode />);
    expect([punya('leaflet-container'), punya('map-pick-cursor')]).toEqual([true, true]);
    rerender(<FloodMap {...props} isPickMode={false} />);
    expect([punya('leaflet-container'), punya('map-pick-cursor')]).toEqual([true, false]);
  });
});
