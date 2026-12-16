import { describe, expect, it } from 'vitest';
import { evaluateHotspotRisk, HISTORICAL_HOTSPOTS, teksSumber, getHotspotPassability } from '../src/lib/geo.js';

const hs = HISTORICAL_HOTSPOTS[0];
const terkini = (nilai, umur = 5) => evaluateHotspotRisk(hs, null, null, false, umur, nilai);

describe('Titik rawan & status peta', () => {
  it('status peta memakai aturan yang sama dengan bot', () => {
    expect(terkini({ mm: 8, jam: '20.00–23.00 WIB', potensi: true })).toMatchObject({ level: 'watch', label: 'Potensi genangan' });
    expect(terkini({ mm: 2, jam: '20.00–23.00 WIB', potensi: false }).level).toBe('safe');
    expect(terkini({ mm: 2, jam: '20.00–23.00 WIB', potensi: false }).keterangan).toContain('~2,0 mm');
  });
  it('tanpa prakiraan atau data basi: "tidak tersedia", bukan aman', () => {
    expect(terkini(null).level).toBe('unavailable');
    expect(terkini({ mm: 2, jam: 'x', potensi: false }, 181).level).toBe('unavailable');
    expect(terkini({ mm: 2, jam: 'x', potensi: false }, null).level).toBe('unavailable');
  });
  it('simulasi tetap memakai ambang per titik', () => {
    const polda = HISTORICAL_HOTSPOTS.find((h) => h.id === 'hs-simpang-polda');
    expect(evaluateHotspotRisk(polda, 1, 30, false).level).toBe('flood');
    expect(evaluateHotspotRisk(polda, 2, 30, false).keterangan).toContain('60 mm vs ambang 48 mm/2 jam');
    expect(evaluateHotspotRisk(polda, 1, 5, false).level).toBe('safe');
  });
  it('tiap titik unik, di dalam kota, dan punya sumber yang jelas', () => {
    expect(new Set(HISTORICAL_HOTSPOTS.map((h) => h.id)).size).toBe(HISTORICAL_HOTSPOTS.length);
    for (const h of HISTORICAL_HOTSPOTS) {
      expect(h.lat).toBeGreaterThan(-3.1); expect(h.lat).toBeLessThan(-2.88);
      expect(h.lng).toBeGreaterThan(104.65); expect(h.lng).toBeLessThan(104.85);
      if (h.sumber) { expect(h.sumber.url).toMatch(/^https:\/\//); expect(h.sumber.tanggal).toMatch(/^2026-\d\d-\d\d$/); }
      expect(teksSumber(h)).not.toContain('undefined');
      expect(getHotspotPassability(h.estDepthCm, 'watch').label).toBeTruthy();
    }
    expect(HISTORICAL_HOTSPOTS.filter((h) => !h.sumber).map((h) => h.id)).toEqual(['hs-parameswara']);
  });
  it('saran rute tidak mengarah ke jalan yang juga diberitakan banjir', () => {
    for (const h of HISTORICAL_HOTSPOTS) expect(h.altRoute || '').not.toMatch(/Angkatan 45|POM IX|Veteran|Soekamto|Basuki|Radial|Mangkunegara|lajur kanan/i);
  });
});
