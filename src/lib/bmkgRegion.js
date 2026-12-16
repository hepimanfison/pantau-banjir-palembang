/**
 * Shared BMKG Region Classifier for JingokBanyu (Web, Share Card, Telegram, & /api/bmkg)
 *
 * Three canonical labels:
 * - 'Palembang terdampak'
 * - 'Sekitar Palembang'
 * - 'Wilayah Sumsel lain'
 */

export const BMKG_REGION_LABELS = {
  PALEMBANG: 'Palembang terdampak',
  SEKITAR: 'Sekitar Palembang',
  OTHER: 'Wilayah Sumsel lain'
};

/**
 * Batas resmi Kota Palembang (mengacu titik pilar Permendagri 134/2022 & kontur 18 kecamatan):
 * - PABU 1/7 (Gandus - Rantau Bayur - Muara Belida): -3.0182, 104.6292
 * - PABU 00 (Jakabaring - Pemulutan - Rambutan): -3.0536, 104.7903
 */
export const PALEMBANG_OFFICIAL_BOUNDARY = [
  [-2.945, 104.635],
  [-2.905, 104.668],
  [-2.885, 104.732],
  [-2.892, 104.795],
  [-2.928, 104.838],
  [-2.988, 104.842],
  [-3.032, 104.828],
  [-3.0536, 104.7903],
  [-3.048, 104.728],
  [-3.028, 104.675],
  [-3.0182, 104.6292]
];

// 18 Kecamatan Resmi Kota Palembang (BPS / Kemendagri)
export const PALEMBANG_KECAMATAN_PATTERNS = [
  { name: 'Alang-Alang Lebar', re: /\balang[\s-]+alang\s+lebar\b/i },
  { name: 'Bukit Kecil', re: /\bbukit\s*kecil\b/i },
  { name: 'Gandus', re: /\bgandus\b/i },
  { name: 'Ilir Barat I', re: /\bilir\s+barat\s+(?:i|1|satu)\b/i },
  { name: 'Ilir Barat II', re: /\bilir\s+barat\s+(?:ii|2|dua)\b/i },
  { name: 'Ilir Timur I', re: /\bilir\s+timur\s+(?:i|1|satu)\b/i },
  { name: 'Ilir Timur II', re: /\bilir\s+timur\s+(?:ii|2|dua)\b/i },
  { name: 'Ilir Timur III', re: /\bilir\s+timur\s+(?:iii|3|tiga)\b/i },
  { name: 'Jakabaring', re: /\bjakabaring\b/i },
  { name: 'Kalidoni', re: /\bkalidoni\b/i },
  { name: 'Kemuning', re: /\bkemuning\b/i },
  { name: 'Kertapati', re: /\bkertapati\b/i },
  { name: 'Plaju', re: /\bplaju\b/i },
  { name: 'Sako', re: /\bsako\b/i },
  { name: 'Seberang Ulu I', re: /\bseberang\s+ulu\s+(?:i|1|satu)\b/i },
  { name: 'Seberang Ulu II', re: /\bseberang\s+ulu\s+(?:ii|2|dua)\b/i },
  { name: 'Sematang Borang', re: /\bsematang\s*borang\b/i },
  { name: 'Sukarami', re: /\bsukarami\b/i },
  { name: 'Kota Palembang', re: /\bkota\s+palembang\b/i }
];

// Kecamatan penyangga / berbatasan langsung dengan Kota Palembang
export const SEKITAR_PALEMBANG_PATTERNS = [
  { name: 'Rambutan', re: /\brambutan\b/i },
  { name: 'Pemulutan', re: /\bpemulutan(?:\s+(?:barat|selatan))?\b/i },
  { name: 'Banyuasin I', re: /\bbanyuasin\s+(?:i|1|satu)\b/i },
  { name: 'Talang Kelapa', re: /\btalang\s+kelapa\b/i },
  { name: 'Sembawa', re: /\bsembawa\b/i },
  { name: 'Tanjung Lago', re: /\btanjung\s+lago\b/i },
  { name: 'Air Kumbang', re: /\bair\s+kumbang\b/i },
  { name: 'Rantau Bayur', re: /\brantau\s+bayur\b/i },
  { name: 'Indralaya Utara', re: /\bindralaya\s+utara\b/i },
  { name: 'Muara Belida', re: /\bmuara\s+belida\b/i }
];

const AREA_EPSILON_DEG2 = 1e-8; // ~120 m2, memastikan sentuhan titik/garis batas bernilai 0 (tidak terdampak)

export function parseCapPolygon(polyStr) {
  if (!polyStr || typeof polyStr !== 'string') return [];
  return polyStr
    .trim()
    .split(/\s+/)
    .map((pair) => {
      const parts = pair.split(',').map(Number);
      if (parts.length < 2 || !Number.isFinite(parts[0]) || !Number.isFinite(parts[1])) {
        return null;
      }
      return [parts[0], parts[1]];
    })
    .filter(Boolean);
}

function polygonSignedArea(poly) {
  if (!poly || poly.length < 3) return 0;
  let sum = 0;
  for (let i = 0; i < poly.length; i++) {
    const [y1, x1] = poly[i];
    const [y2, x2] = poly[(i + 1) % poly.length];
    sum += x1 * y2 - x2 * y1;
  }
  return sum / 2;
}

export function polygonArea(poly) {
  return Math.abs(polygonSignedArea(poly));
}

function ensureCCW(poly) {
  if (!poly || poly.length < 3) return [];
  return polygonSignedArea(poly) < 0 ? [...poly].reverse() : [...poly];
}

// Sutherland-Hodgman polygon clipping against a single directed half-plane edge A -> B (left side is inside for CCW)
function clipPolygonAgainstEdge(subjectPoly, edgeA, edgeB) {
  if (!subjectPoly || subjectPoly.length === 0) return [];
  const [ay, ax] = edgeA;
  const [by, bx] = edgeB;
  const isInside = ([py, px]) => (bx - ax) * (py - ay) - (by - ay) * (px - ax) >= 0;
  const intersect = ([p1y, p1x], [p2y, p2x]) => {
    const dx1 = p2x - p1x;
    const dy1 = p2y - p1y;
    const dx2 = bx - ax;
    const dy2 = by - ay;
    const denom = dx1 * dy2 - dy1 * dx2;
    if (Math.abs(denom) < 1e-15) return [p1y, p1x];
    const t = ((ax - p1x) * dy2 - (ay - p1y) * dx2) / denom;
    return [p1y + t * dy1, p1x + t * dx1];
  };

  const output = [];
  let prev = subjectPoly[subjectPoly.length - 1];
  let prevIn = isInside(prev);

  for (const curr of subjectPoly) {
    const currIn = isInside(curr);
    if (currIn) {
      if (!prevIn) output.push(intersect(prev, curr));
      output.push(curr);
    } else if (prevIn) {
      output.push(intersect(prev, curr));
    }
    prev = curr;
    prevIn = currIn;
  }
  return output;
}

// Clip arbitrary polygon against a convex clip polygon
function clipPolygonToConvex(subjectPoly, convexClipPoly) {
  let output = [...subjectPoly];
  const clipCCW = ensureCCW(convexClipPoly);
  for (let i = 0; i < clipCCW.length; i++) {
    const a = clipCCW[i];
    const b = clipCCW[(i + 1) % clipCCW.length];
    output = clipPolygonAgainstEdge(output, a, b);
    if (output.length < 3) return [];
  }
  return output;
}

// Triangulasi fan dari centroid untuk poligon batas Palembang (star-shaped) agar akurat untuk irisan poligon non-konveks
function buildPalembangTriangles() {
  const poly = ensureCCW(PALEMBANG_OFFICIAL_BOUNDARY);
  const cy = poly.reduce((s, p) => s + p[0], 0) / poly.length;
  const cx = poly.reduce((s, p) => s + p[1], 0) / poly.length;
  const center = [cy, cx];
  const tris = [];
  for (let i = 0; i < poly.length; i++) {
    tris.push([center, poly[i], poly[(i + 1) % poly.length]]);
  }
  return tris;
}

const PALEMBANG_TRIANGLES = buildPalembangTriangles();

/**
 * Hitung luas irisan poligon CAP terhadap batas resmi Kota Palembang.
 * Bersentuhan di garis batas atau sudut bernilai 0 -> bukan terdampak.
 */
export function computePalembangIntersectionArea(capPolygon) {
  if (!capPolygon || capPolygon.length < 3) return 0;
  let totalArea = 0;
  for (const tri of PALEMBANG_TRIANGLES) {
    const clipped = clipPolygonToConvex(capPolygon, tri);
    if (clipped.length >= 3) {
      totalArea += polygonArea(clipped);
    }
  }
  return totalArea;
}

export function matchKecamatanLists(text) {
  const cleanText = String(text || '');
  const palembangMatches = PALEMBANG_KECAMATAN_PATTERNS
    .filter((p) => p.re.test(cleanText))
    .map((p) => p.name);
  const sekitarMatches = SEKITAR_PALEMBANG_PATTERNS
    .filter((p) => p.re.test(cleanText))
    .map((p) => p.name);
  return { palembangMatches, sekitarMatches };
}

/**
 * Fungsi tunggal penentu wilayah peringatan BMKG untuk Web, Share Card, Telegram, dan /api/bmkg.
 * Menerima objek alert tunggal (atau array alerts bila ingin menentukan level terparah).
 */
export function classifyBmkgAlertRegion(alertOrList, { logger = null } = {}) {
  if (Array.isArray(alertOrList)) {
    if (alertOrList.length === 0) {
      return {
        label: BMKG_REGION_LABELS.OTHER,
        tier: 'other',
        affectsPalembang: false,
        isSekitar: false
      };
    }
    const results = alertOrList.map((a) => classifyBmkgAlertRegion(a, { logger }));
    const hitPalembang = results.find((r) => r.tier === 'palembang');
    if (hitPalembang) return hitPalembang;
    const hitSekitar = results.find((r) => r.tier === 'sekitar');
    if (hitSekitar) return hitSekitar;
    return results[0];
  }

  const alert = alertOrList || {};
  const combinedText = [alert.areaDesc, alert.description, alert.title].filter(Boolean).join(' ');
  const { palembangMatches, sekitarMatches } = matchKecamatanLists(combinedText);
  const hasPalembangText = palembangMatches.length > 0;
  const hasSekitarText = sekitarMatches.length > 0;

  // Cek poligon bila tersedia (array of polygon strings or coordinate arrays)
  const rawPolygons = Array.isArray(alert.polygons) ? alert.polygons : [];
  let maxIntersectionArea = 0;
  let hasPolygonData = false;

  for (const poly of rawPolygons) {
    const parsed = typeof poly === 'string' ? parseCapPolygon(poly) : poly;
    if (parsed && parsed.length >= 3) {
      hasPolygonData = true;
      const area = computePalembangIntersectionArea(parsed);
      if (area > maxIntersectionArea) maxIntersectionArea = area;
    }
  }

  const polygonAreaHit = maxIntersectionArea > AREA_EPSILON_DEG2;
  const mismatch = hasPolygonData && polygonAreaHit !== hasPalembangText;

  if (mismatch && typeof logger === 'function') {
    logger({
      title: alert.title || '',
      polygonAreaHit,
      maxIntersectionArea,
      hasPalembangText,
      palembangMatches,
      sekitarMatches
    });
  }

  // Jika alert sudah memiliki region_label hasil klasifikasi server yang valid & tidak ada rawPolygons baru,
  // tetap hormati hasil konsisten bila tidak ada data teks/poligon yang membantah, atau hitung ulang dari teks + poligon.
  let tier = 'other';
  if (hasPalembangText || polygonAreaHit) {
    tier = 'palembang';
  } else if (hasSekitarText) {
    tier = 'sekitar';
  } else if (!hasPolygonData && !combinedText && alert.region_label) {
    if (alert.region_label === BMKG_REGION_LABELS.PALEMBANG) tier = 'palembang';
    else if (alert.region_label === BMKG_REGION_LABELS.SEKITAR) tier = 'sekitar';
  }

  const label =
    tier === 'palembang'
      ? BMKG_REGION_LABELS.PALEMBANG
      : tier === 'sekitar'
        ? BMKG_REGION_LABELS.SEKITAR
        : BMKG_REGION_LABELS.OTHER;

  return {
    label,
    tier,
    affectsPalembang: tier === 'palembang',
    isSekitar: tier === 'sekitar',
    polygonAreaHit,
    intersectionAreaDeg2: maxIntersectionArea,
    palembangMatches,
    sekitarMatches,
    mismatch
  };
}
