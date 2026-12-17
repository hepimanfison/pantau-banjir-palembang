import { HISTORICAL_HOTSPOTS } from './titikRawan.js';

/** Kata kunci pengenal 26 titik awal di teks berita (sudah dinormalkan). */
const KATA_KUNCI = {
  'hs-angkatan-66': ['angkatan 66', 'jambu'],
  'hs-pipa-reja': ['pipa reja'],
  'hs-seduduk-putih': ['seduduk putih'],
  'hs-sekip': ['sekip', 'ampibi', 'amphibi'],
  'hs-simpang-polda': ['polda', 'uigm', 'indo global mandiri'],
  'hs-basuki-rahmat': ['basuki rahmat'],
  'hs-underpass-patal': ['patal'],
  'hs-simanjuntak': ['simanjuntak'],
  'hs-angkatan-45': ['angkatan 45'],
  'hs-pom-ix': ['pom ix', 'pom 9'],
  'hs-rivai-angkatan45': ['rivai', 'simpang lima dprd'],
  'hs-kasnariansyah': ['kasnariansyah'],
  'hs-kambang-iwak': ['kambang iwak', 'tasik'],
  'hs-salim-batubara': ['mayor salim batubara', 'salim batubara'],
  'hs-burlian-palimo': ['palimo', 'siti fatimah', 'km 5', 'km5', 'kilometer 5', 'pal 5'],
  'hs-burlian-da': ['darma agung'],
  'hs-burlian-damri': ['damri'],
  'hs-veteran': ['veteran'],
  'hs-sukabangun': ['sukabangun', 'suka bangun'],
  'hs-siti-khodijah': ['siti khadijah', 'siti khodijah', 'siti khadija'],
  'hs-smkn-2': ['smkn 2', 'smk negeri 2'],
  'hs-mayor-ruslan': ['mayor ruslan', 'kolam iba'],
  'hs-bay-salim': ['bay salim'],
  'hs-ra-rozak': ['abdul rozak', 'sma kumbang'],
  'hs-asrama-haji': ['asrama haji', 'harun sohar'],
  'hs-parameswara': ['parameswara']
};
export const ID_BERKATA_KUNCI = Object.keys(KATA_KUNCI);

// Ruas panjang yang sudah punya beberapa titik: nama ruasnya saja tidak menunjuk titik tertentu
const RUAS_SUDAH_ADA = ['burlian', 'demang lebar daun', 'demang', 'soekamto', 'sukamto'];

export function normalkan(teks) {
  return ` ${String(teks || '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\b(jalan|jln|jl|kawasan|ruas|daerah|wilayah|palembang)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()} `;
}

const memuat = (teks, kata) => teks.includes(` ${kata} `);

/**
 * Cocokkan nama lokasi dari berita dengan titik yang sudah ada.
 * { ids: [...] } = titik dikenal, { umum: true } = ruas panjang tanpa bagian jelas, {} = belum dikenal.
 */
export function kenaliTitik(nama) {
  const teks = normalkan(nama);
  const ids = HISTORICAL_HOTSPOTS.filter((h) => {
    const kunci = KATA_KUNCI[h.id] || [normalkan(h.name).trim()];
    // "Bay Salim Batubara" adalah Jl. Bay Salim, bukan Jl. Mayor Salim Batubara
    if (h.id === 'hs-salim-batubara' && memuat(teks, 'bay salim')) return false;
    return kunci.some((k) => k && memuat(teks, k));
  }).map((h) => h.id);
  if (ids.length) return { ids };
  if (RUAS_SUDAH_ADA.some((r) => memuat(teks, r))) return { umum: true };
  return {};
}
