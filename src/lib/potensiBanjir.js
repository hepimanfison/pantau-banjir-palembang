import { HISTORICAL_HOTSPOTS } from './titikRawan.js';

/**
 * Potensi genangan untuk notifikasi bot (server) dan status titik rawan di peta (browser).
 *
 * Aturan: total hujan >= 7 mm dalam 3 jam pada prakiraan GFS, untuk titik rawan di dalam radius warga.
 * Dasarnya uji balik Des 2025 - Des 2026 (Open-Meteo Historical Forecast) terhadap 8 hari banjir
 * yang diberitakan media: 5 dari 8 tertangkap, dengan sekitar 40 hari peringatan setahun.
 * Ambang per titik (25-48 mm/jam) hanya untuk Mode Simulasi: prakiraan jam-jaman tertinggi setahun
 * hanya 13,3 mm, jadi dengan ambang itu peringatan tidak akan pernah terkirim.
 */
export const AMBANG_3JAM_MM = 7;

// Pusat kota, bukan titik pantauan warga: lokasi warga sengaja tidak dikirim ke penyedia cuaca.
const PRAKIRAAN_URL =
  'https://api.open-meteo.com/v1/forecast?latitude=-2.9761&longitude=104.7754' +
  '&hourly=precipitation&models=gfs_seamless&forecast_hours=7&timezone=Asia%2FJakarta';

const jamWib = (iso, geser = 0) => {
  const jam = (Number(String(iso).slice(11, 13)) + geser + 24) % 24;
  return `${String(jam).padStart(2, '0')}.00`;
};

/** null = data tidak tersedia (jangan dibaca sebagai "tidak ada potensi"). */
export function nilaiHujan(data) {
  const waktu = data?.hourly?.time;
  const hujan = data?.hourly?.precipitation;
  // Nilai pada jam T adalah hujan satu jam sebelum T, jadi indeks 0 sudah lewat
  if (!Array.isArray(waktu) || !Array.isArray(hujan) || hujan.length < 4) return null;
  let terbesar = null;
  for (let i = 1; i + 2 < hujan.length; i += 1) {
    const jendela = hujan.slice(i, i + 3);
    if (!jendela.every((v) => typeof v === 'number' && Number.isFinite(v))) continue;
    const mm = jendela.reduce((a, b) => a + b, 0);
    const item = { mm, jam: `${jamWib(waktu[i], -1)}–${jamWib(waktu[i + 2])} WIB` };
    if (mm >= AMBANG_3JAM_MM) return { ...item, potensi: true };
    if (!terbesar || mm > terbesar.mm) terbesar = item;
  }
  return terbesar && { ...terbesar, potensi: false };
}

export async function ambilNilaiHujan() {
  try {
    const res = await fetch(PRAKIRAAN_URL, { signal: AbortSignal.timeout?.(5000) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const nilai = nilaiHujan(await res.json());
    if (!nilai) throw new Error('isi tidak lengkap');
    return nilai;
  } catch (err) {
    console.error('Prakiraan potensi banjir gagal:', err?.message);
    return null;
  }
}

function jarakKm(lat1, lng1, lat2, lng2) {
  const rad = Math.PI / 180;
  const a =
    Math.sin(((lat2 - lat1) * rad) / 2) ** 2 +
    Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(((lng2 - lng1) * rad) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(a));
}

/** Di server, panggil muatTitikRawan() lebih dulu supaya titik dari berita ikut dihitung. */
export function titikRawanDalamRadius(lat, lng, radiusKm) {
  return HISTORICAL_HOTSPOTS
    .map((h) => ({ id: h.id, name: h.name, km: jarakKm(lat, lng, h.lat, h.lng) }))
    .filter((h) => h.km <= radiusKm)
    .sort((a, b) => a.km - b.km);
}

export const DEKAT_TITIK_RAWAN_KM = 0.5;

/** Titik rawan terdekat dari sebuah lokasi: { name, km, dekat } */
export function titikRawanTerdekat(lat, lng) {
  const [t] = titikRawanDalamRadius(Number(lat), Number(lng), Infinity);
  return t ? { ...t, dekat: t.km <= DEKAT_TITIK_RAWAN_KM } : null;
}

export const angkaMm = (mm) => mm.toFixed(1).replace('.', ',');
