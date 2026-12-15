export const PALEMBANG_CENTER = [-2.9761, 104.7754];
export const PALEMBANG_ZOOM = 13;

export const RISK_STYLE_MAP = {
  high: { color: '#ef4444', fillColor: '#ef4444', fillOpacity: 0.25, weight: 2, label: 'Risiko Tinggi' },
  medium: { color: '#f97316', fillColor: '#f97316', fillOpacity: 0.20, weight: 2, label: 'Risiko Sedang' },
  low: { color: '#eab308', fillColor: '#eab308', fillOpacity: 0.15, weight: 2, label: 'Risiko Rendah' }
};

/**
 * 11 Titik Rawan Banjir Historis Kota Palembang (referensi fokus penanganan drainase Pemkot/BPBD)
 * thresholdMm: ambang batas akumulasi hujan indikatif (mm) sebelum genangan mulai terbentuk
 * tidalSensitive: apakah lokasi terpengaruh langsung pasang Sungai Musi (backwater)
 */
export const HOTSPOT_THRESHOLD_META = {
  sumber_titik: 'Daftar 11 titik prioritas penanganan genangan Kota Palembang',
  sumber_ambang: 'Perkiraan pengembang, belum divalidasi',
  durasi_ambang: '1 jam (atau akumulasi 1–3 jam pada simulasi)',
  metode_ambang: 'Membandingkan akumulasi hujan (mm) terhadap ambang indikatif; titik sensitif pasang Musi turun ~28% saat skenario pasang aktif.',
  tanggal_tinjau: '15 Des 2026',
  keyakinan: 'Rendah (indikatif)'
};

export const HISTORICAL_HOTSPOTS = [
  {
    id: 'hs-simpang-polda',
    sitajirCctv: 'KR. Polda',
    estDepthCm: '40–60 cm',
    name: 'Simpang Polda – Jl. Demang Lebar Daun (UIGM)',
    subDas: 'Sub-DAS Bendung',
    lat: -2.9652,
    lng: 104.7588,
    thresholdMm: 30,
    tidalSensitive: false,
    cause: 'Penyempitan aliran pada crossdrain bawah flyover & gangguan drainase simpang.',
    altRoute: 'Gunakan Jl. Sumpah Pemuda atau Jl. Angkatan 45 saat hujan lebat.'
  },
  {
    id: 'hs-basuki-rahmat',
    estDepthCm: '50–80 cm',
    name: 'Jl. Basuki Rahmat (Bank Sinarmas / Simpang Patal)',
    subDas: 'Sub-DAS Bendung',
    lat: -2.9605,
    lng: 104.7685,
    thresholdMm: 25,
    tidalSensitive: true,
    cause: 'Cekungan rendah & dipengaruhi langsung pasang air Sungai Musi.',
    altRoute: 'Hindari lajur lambat depan Bank Sinarmas; alihkan via Jl. R. Soekamto.'
  },
  {
    id: 'hs-mayor-ruslan',
    sitajirCctv: 'Jl. Dr. M. Isa dan Jl. Mayor Ruslan (SimpangTiga)',
    estDepthCm: '35–55 cm',
    name: 'Jl. Mayor Ruslan (Kolam IBA) – Bay Salim',
    subDas: 'Sub-DAS Bendung',
    lat: -2.9665,
    lng: 104.7645,
    thresholdMm: 35,
    tidalSensitive: false,
    cause: 'Sedimentasi saluran dan penyempitan aliran (bottleneck) menuju Kolam IBA.',
    altRoute: 'Gunakan Jl. Veteran atau Jl. Jend. Sudirman.'
  },
  {
    id: 'hs-sekip',
    sitajirCctv: 'Jl. Ampibi (Pasar Amphibi)',
    estDepthCm: '45–70 cm',
    name: 'Kawasan Sekip & Jl. Amphibi',
    subDas: 'Sub-DAS Bendung',
    lat: -2.9590,
    lng: 104.7580,
    thresholdMm: 30,
    tidalSensitive: true,
    cause: 'Limpasan Sungai Bendung saat debit hujan tinggi bersamaan pasang Musi.',
    altRoute: 'Pantau ketinggian air di jembatan Sekip sebelum melintas.'
  },
  {
    id: 'hs-siti-khodijah',
    sitajirCctv: 'KR. Siti Khodijah',
    estDepthCm: '40–65 cm',
    name: 'Jl. Demang Lebar Daun (RS Islam Siti Khodijah)',
    subDas: 'Sub-DAS Lambidaro',
    lat: -2.9765,
    lng: 104.7370,
    thresholdMm: 32,
    tidalSensitive: true,
    cause: 'Sedimentasi outlet kolam retensi, pengaruh pasang sungai & penyempitan sempadan.',
    altRoute: 'Gunakan jalur lingkar Jl. POM IX atau Jl. Soekarno-Hatta.'
  },
  {
    id: 'hs-rivai-angkatan45',
    estDepthCm: '30–50 cm',
    name: 'Jl. Kapten A. Rivai (Simpang 5) – Angkatan 45',
    subDas: 'Sub-DAS Sekanak',
    lat: -2.9795,
    lng: 104.7495,
    thresholdMm: 38,
    tidalSensitive: false,
    cause: 'Kapasitas saluran & dimensi outlet crossdrain kecil saat debit puncak.',
    altRoute: 'Alihkan kendaraan kecil via Jl. Tasik atau Jl. Radial.'
  },
  {
    id: 'hs-kambang-iwak',
    estDepthCm: '25–45 cm',
    name: 'Kawasan Kambang Iwak Besak (Jl. Tasik)',
    subDas: 'Sub-DAS Sekanak',
    lat: -2.9903,
    lng: 104.7465,
    thresholdMm: 45,
    tidalSensitive: false,
    cause: 'Tingginya sedimentasi pada badan air kolam retensi Kambang Iwak.',
    altRoute: 'Gunakan sisi luar Jl. Merdeka saat air kolam meluap.'
  },
  {
    id: 'hs-burlian-palimo',
    estDepthCm: '40–65 cm',
    name: 'Jl. Kol. H. Burlian (Palimo – KM 5)',
    subDas: 'Sub-DAS Lambidaro',
    lat: -2.9485,
    lng: 104.7325,
    thresholdMm: 40,
    tidalSensitive: false,
    cause: 'Sedimentasi tinggi dan penumpukan sampah pada saluran crossdrain.',
    altRoute: 'Gunakan lajur tengah yang lebih tinggi atau Jl. Soekarno-Hatta.'
  },
  {
    id: 'hs-asrama-haji',
    estDepthCm: '35–55 cm',
    name: 'Kawasan Asrama Haji (Jl. Letjen Harun Sohar)',
    subDas: 'Sub-DAS Lambidaro / Talang Jambe',
    lat: -2.9196,
    lng: 104.7118,
    thresholdMm: 42,
    tidalSensitive: false,
    cause: 'Penyempitan aliran (bottleneck) pada pintu masuk saluran utama.',
    altRoute: 'Gunakan akses Jl. Bypass Alang-Alang Lebar.'
  },
  {
    id: 'hs-ra-rozak',
    sitajirCctv: 'Jl. Residen Abdul Rozak (Simpang Celentang)',
    estDepthCm: '30–50 cm',
    name: 'Jl. R.A. Rozak (Kumbang & Sekitarnya)',
    subDas: 'Sub-DAS Buah',
    lat: -2.9686,
    lng: 104.7725,
    thresholdMm: 42,
    tidalSensitive: true,
    cause: 'Kapasitas drainase kawasan timur & perlambatan aliran saat pasang Sungai Musi.',
    altRoute: 'Gunakan Jl. MP Mangkunegara.'
  },
  {
    id: 'hs-parameswara',
    estDepthCm: '30–50 cm',
    name: 'Jl. Demang Lebar Daun (Simpang Parameswara)',
    subDas: 'Sub-DAS Lambidaro',
    lat: -2.9926,
    lng: 104.7268,
    thresholdMm: 48,
    tidalSensitive: false,
    cause: 'Luapan saluran drainase sisi barat menuju kawasan Bukit Lama.',
    altRoute: 'Ambil lajur kanan yang lebih tinggi atau via Jl. Macan Lindungan.'
  }
];

/**
 * Evaluasi status risiko indikatif suatu titik historis berdasarkan
 * akumulasi hujan (intensitas * durasi jam) dan faktor pasang Sungai Musi.
 */
export const WASPADA_RATIO = 0.7;
export const MAX_WEATHER_AGE_MINUTES = 180;

const isValidNum = (value) => value !== null && value !== undefined && Number.isFinite(value) && value >= 0;

export function getForecastLevel({ rainMm, thresholdMm, ageMinutes }) {
  if (!isValidNum(rainMm) || !isValidNum(thresholdMm) || !isValidNum(ageMinutes)) {
    return 'tidak_tersedia';
  }
  if (thresholdMm === 0 || ageMinutes > MAX_WEATHER_AGE_MINUTES) {
    return 'tidak_tersedia';
  }
  if (rainMm >= thresholdMm) return 'potensi_tinggi';
  if (rainMm >= thresholdMm * WASPADA_RATIO) return 'waspada';
  return 'belum_ada_indikasi';
}

/**
 * Evaluasi status indikatif suatu titik historis berdasarkan akumulasi hujan dan umur data.
 * Memisahkan mode 'terkini' (pakai prakiraan) vs 'simulasi' (pakai skenario pengguna).
 */
export function evaluateHotspotRisk(hotspot, durationHours, intensityMmPerHour, musiHighTide, ageMinutes = 0, explicitRainMm = null) {
  const totalRainMm = explicitRainMm !== null
    ? explicitRainMm
    : (isValidNum(durationHours) && isValidNum(intensityMmPerHour) ? Number((durationHours * intensityMmPerHour).toFixed(1)) : null);

  const effectiveThreshold = hotspot.tidalSensitive && musiHighTide
    ? Math.round(hotspot.thresholdMm * 0.72)
    : hotspot.thresholdMm;

  const forecastLevel = getForecastLevel({
    rainMm: totalRainMm,
    thresholdMm: effectiveThreshold,
    ageMinutes
  });

  if (forecastLevel === 'tidak_tersedia') {
    return {
      level: 'unavailable',
      forecastLevel,
      label: 'Data tidak tersedia',
      color: '#64748b',
      bgClass: 'bg-slate-200 text-slate-700',
      effectiveThreshold,
      totalRainMm: null
    };
  }
  if (forecastLevel === 'potensi_tinggi') {
    return {
      level: 'flood',
      forecastLevel,
      label: 'Potensi genangan tinggi',
      color: '#ef4444',
      bgClass: 'bg-red-500 text-white',
      effectiveThreshold,
      totalRainMm
    };
  }
  if (forecastLevel === 'waspada') {
    return {
      level: 'watch',
      forecastLevel,
      label: 'Waspada genangan',
      color: '#f59e0b',
      bgClass: 'bg-amber-400 text-slate-900',
      effectiveThreshold,
      totalRainMm
    };
  }
  return {
    level: 'safe',
    forecastLevel,
    label: 'Belum ada indikasi',
    color: '#10b981',
    bgClass: 'bg-emerald-500 text-white',
    effectiveThreshold,
    totalRainMm
  };
}

export function getDefaultRiskLayers() {
  return [
    {
      id: 'risk-bendung-high',
      layer_name: 'Zona Sub-DAS Bendung (Sekip - Basuki Rahmat)',
      risk_level: 'high',
      is_active: true,
      geojson_data: {
        type: 'FeatureCollection',
        features: [{
          type: 'Feature',
          properties: { name: 'Cekungan Sub-DAS Bendung', desc: 'Kawasan cekungan drainase utama Sekip, Simpang Polda, dan Jl. Basuki Rahmat.' },
          geometry: {
            type: 'Polygon',
            coordinates: [[
              [104.7545, -2.9535],
              [104.7775, -2.9535],
              [104.7810, -2.9665],
              [104.7695, -2.9715],
              [104.7550, -2.9685],
              [104.7545, -2.9535]
            ]]
          }
        }]
      }
    },
    {
      id: 'risk-sekanak-medium',
      layer_name: 'Zona Sub-DAS Sekanak (Kapten A. Rivai - Masjid Agung)',
      risk_level: 'medium',
      is_active: true,
      geojson_data: {
        type: 'FeatureCollection',
        features: [{
          type: 'Feature',
          properties: { name: 'Koridor Sub-DAS Sekanak', desc: 'Kawasan aliran Sungai Sekanak menuju muara Sungai Musi.' },
          geometry: {
            type: 'Polygon',
            coordinates: [[
              [104.7470, -2.9745],
              [104.7645, -2.9755],
              [104.7660, -2.9905],
              [104.7520, -2.9910],
              [104.7460, -2.9825],
              [104.7470, -2.9745]
            ]]
          }
        }]
      }
    },
    {
      id: 'risk-lambidaro-low',
      layer_name: 'Zona Sub-DAS Lambidaro (Demang Lebar Daun)',
      risk_level: 'low',
      is_active: true,
      geojson_data: {
        type: 'FeatureCollection',
        features: [{
          type: 'Feature',
          properties: { name: 'Koridor Sub-DAS Lambidaro', desc: 'Kawasan genangan temporer saat hujan intensitas tinggi di barat kota.' },
          geometry: {
            type: 'Polygon',
            coordinates: [[
              [104.7185, -2.9830],
              [104.7365, -2.9835],
              [104.7375, -2.9975],
              [104.7200, -2.9970],
              [104.7185, -2.9830]
            ]]
          }
        }]
      }
    }
  ];
}

export const HEALTH_AND_EVAC_FACILITIES = [
  { id: 'fac-rsmh', name: 'RSUP Dr. Mohammad Hoesin Palembang', type: 'hospital', lat: -2.9663, lng: 104.7498, address: 'Jl. Jend. Sudirman KM 3.5, Sekip Jaya', info: 'IGD 24 Jam & RS Rujukan Utama Sumsel' },
  { id: 'fac-bari', name: 'RSUD Palembang BARI', type: 'hospital', lat: -3.0100, lng: 104.7700, address: 'Jl. Panca Usaha No. 1, 5 Ulu', info: 'IGD 24 Jam Seberang Ulu' },
  { id: 'fac-charitas', name: 'RS Charitas KM 7 (RS Myria)', type: 'hospital', lat: -2.9399, lng: 104.7270, address: 'Jl. Kolonel H. Burlian KM 7, Sukarami', info: 'IGD 24 Jam Koridor Utara' },
  { id: 'fac-posko-agung', name: 'Posko Evakuasi Masjid Agung Palembang', type: 'evac', lat: -2.9878, lng: 104.7598, address: 'Jl. Jend. Sudirman, 19 Ilir', info: 'Posko Siaga BPBD & Titik Kumpul' }
];

export const RIVERS_GEOJSON = {
  type: 'FeatureCollection',
  features: [
    {
      type: 'Feature',
      properties: { name: 'Sungai Musi (Alur Utama)', width: 5 },
      geometry: {
        type: 'LineString',
        coordinates: [
          [104.7100, -3.0120], [104.7320, -3.0055], [104.7510, -2.9975],
          [104.7640, -2.9925], [104.7820, -2.9895], [104.8060, -2.9840], [104.8250, -2.9790]
        ]
      }
    },
    {
      type: 'Feature',
      properties: { name: 'Sungai Bendung (Kanal Utama)', width: 3 },
      geometry: {
        type: 'LineString',
        coordinates: [
          [104.7610, -2.9480], [104.7665, -2.9595], [104.7720, -2.9710], [104.7775, -2.9825], [104.7810, -2.9895]
        ]
      }
    },
    {
      type: 'Feature',
      properties: { name: 'Sungai Sekanak', width: 2.5 },
      geometry: {
        type: 'LineString',
        coordinates: [
          [104.7495, -2.9740], [104.7545, -2.9820], [104.7575, -2.9890], [104.7590, -2.9945]
        ]
      }
    },
    {
      type: 'Feature',
      properties: { name: 'Sungai Lambidaro', width: 2.5 },
      geometry: {
        type: 'LineString',
        coordinates: [
          [104.7220, -2.9760], [104.7268, -2.9926], [104.7315, -3.0050]
        ]
      }
    }
  ]
};

function pointInRing(lng, lat, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0], yi = ring[i][1];
    const xj = ring[j][0], yj = ring[j][1];
    const intersect = ((yi > lat) !== (yj > lat)) &&
      (lng < (xj - xi) * (lat - yi) / ((yj - yi) || 1e-12) + xi);
    if (intersect) inside = !inside;
  }
  return inside;
}

function pointInGeometry(lng, lat, geometry) {
  if (!geometry) return false;
  if (geometry.type === 'Polygon') {
    const rings = geometry.coordinates;
    if (!rings?.length || !pointInRing(lng, lat, rings[0])) return false;
    for (let i = 1; i < rings.length; i++) {
      if (pointInRing(lng, lat, rings[i])) return false;
    }
    return true;
  }
  if (geometry.type === 'MultiPolygon') {
    return geometry.coordinates.some((poly) => {
      if (!poly?.length || !pointInRing(lng, lat, poly[0])) return false;
      for (let i = 1; i < poly.length; i++) {
        if (pointInRing(lng, lat, poly[i])) return false;
      }
      return true;
    });
  }
  return false;
}

export function checkPointInRiskZones(lat, lng, riskLayers) {
  for (const layer of riskLayers) {
    if (!layer.is_active || !layer.geojson_data) continue;
    const gj = layer.geojson_data;
    if (gj.type === 'FeatureCollection' && Array.isArray(gj.features)) {
      if (gj.features.some((f) => pointInGeometry(lng, lat, f.geometry))) return true;
    } else if (gj.type === 'Feature') {
      if (pointInGeometry(lng, lat, gj.geometry)) return true;
    } else if (gj.type === 'Polygon' || gj.type === 'MultiPolygon') {
      if (pointInGeometry(lng, lat, gj)) return true;
    }
  }
  return false;
}

export function getSeverityMeta(severity, status) {
  if (status === 'receded') {
    return { label: 'Sudah Surut', hex: '#64748b', badgeClass: 'bg-slate-200 text-slate-700', dotClass: 'bg-slate-400' };
  }
  if (severity === 'high') {
    return { label: 'Tinggi', hex: '#ef4444', badgeClass: 'bg-red-500 text-white', dotClass: 'bg-red-500' };
  }
  if (severity === 'medium') {
    return { label: 'Sedang', hex: '#f97316', badgeClass: 'bg-orange-500 text-white', dotClass: 'bg-orange-500' };
  }
  return { label: 'Rendah', hex: '#eab308', badgeClass: 'bg-amber-400 text-slate-900', dotClass: 'bg-amber-400' };
}

/**
 * Menghitung jarak garis lurus (km) antara dua koordinat GPS (Haversine)
 */
export function haversineKm(lat1, lng1, lat2, lng2) {
  const R = 6371;
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function formatDistanceId(km) {
  if (km < 1) return `${Math.round(km * 1000)} m`;
  return `${km.toFixed(1)} km`;
}

export const PALEMBANG_LANDMARKS = [
  { id: 'lm-ampera', name: 'Jembatan Ampera', area: 'Pusat Kota / Sungai Musi', lat: -2.9917, lng: 104.7635 },
  { id: 'lm-pasar16', name: 'Pasar 16 Ilir', area: 'Ilir Timur I', lat: -2.9896, lng: 104.7646 },
  { id: 'lm-jakabaring', name: 'Jakabaring Sport City (JSC)', area: 'Seberang Ulu I', lat: -3.0165, lng: 104.7915 },
  { id: 'lm-unsri', name: 'Universitas Sriwijaya (Kampus Bukit)', area: 'Bukit Besar', lat: -2.9852, lng: 104.7322 },
  { id: 'lm-picon', name: 'Palembang Icon Mall (Jl. POM IX)', area: 'Ilir Barat I', lat: -2.9776, lng: 104.7429 },
  { id: 'lm-ptc', name: 'Palembang Trade Center (PTC Mall)', area: 'Jl. R. Soekamto', lat: -2.9508, lng: 104.7615 },
  { id: 'lm-smb2', name: 'Bandara Sultan Mahmud Badaruddin II', area: 'Talang Betutu', lat: -2.8983, lng: 104.7000 },
  { id: 'lm-kertapati', name: 'Stasiun Kertapati', area: 'Kertapati', lat: -3.0258, lng: 104.7453 },
  { id: 'lm-bkb', name: 'Benteng Kuto Besak (BKB)', area: '19 Ilir', lat: -2.9911, lng: 104.7600 },
  { id: 'lm-pim', name: 'Palembang Indah Mall (PIM)', area: 'Jl. Letkol Iskandar', lat: -2.9844, lng: 104.7568 }
];

export const EMERGENCY_CONTACTS = [
  { label: 'Darurat 112', sub: 'Pemkot / BPBD', phone: '112', colorClass: 'bg-red-600 hover:bg-red-700 text-white' },
  { label: 'Basarnas 115', sub: 'Evakuasi Air', phone: '115', colorClass: 'bg-orange-500 hover:bg-orange-600 text-white' },
  { label: 'Damkar 113', sub: 'Penyelamatan', phone: '113', colorClass: 'bg-slate-800 hover:bg-slate-900 text-white' }
];

export const SAFETY_NOTICE =
  'Jangan menerobos genangan yang dalam, berarus, atau tidak terlihat dasarnya. Ikuti arahan petugas di lokasi.';

export function getVehiclePassability(depthCm, status = 'active') {
  if (status === 'receded' || Number(depthCm) <= 10) {
    return {
      label: 'Tetap cek kondisi jalan (data tidak mengamati jalan langsung)',
      shortLabel: 'Tetap cek kondisi jalan',
      badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
      dotColor: '#10b981'
    };
  }
  if (Number(depthCm) <= 25) {
    return {
      label: 'Waspada, cek kondisi terbaru',
      shortLabel: 'Waspada, cek kondisi terbaru',
      badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
      dotColor: '#f59e0b'
    };
  }
  return {
    label: 'Ada laporan genangan, hindari',
    shortLabel: 'Ada laporan genangan, hindari',
    badgeClass: 'bg-red-50 text-red-700 border-red-200',
    dotColor: '#ef4444'
  };
}

export function getHotspotPassability(estDepthCm, level) {
  if (level === 'unavailable') {
    return {
      label: 'Data tidak tersedia — tetap cek kondisi jalan',
      shortLabel: 'Data tidak tersedia',
      badgeClass: 'bg-slate-100 text-slate-700 border-slate-200',
      dotColor: '#64748b'
    };
  }
  if (level === 'safe') {
    return {
      label: 'Tetap cek kondisi jalan (bukan jaminan bebas genangan)',
      shortLabel: 'Tetap cek kondisi jalan',
      badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
      dotColor: '#10b981'
    };
  }
  if (level === 'watch') {
    return {
      label: 'Waspada, cek kondisi terbaru',
      shortLabel: 'Waspada, cek kondisi terbaru',
      badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
      dotColor: '#f59e0b'
    };
  }
  return {
    label: 'Pertimbangkan rute lain',
    shortLabel: 'Pertimbangkan rute lain',
    badgeClass: 'bg-red-50 text-red-700 border-red-200',
    dotColor: '#ef4444'
  };
}

export function getGoogleMapsUrl(lat, lng) {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${lat},${lng}`)}`;
}

export function buildWhatsAppShareUrl(text) {
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

export function getGoogleMapsDirectionsUrl(originLat, originLng, destLat, destLng, destName = '') {
  const destination = destName
    ? `${destName}, Palembang`
    : `${destLat},${destLng}`;
  const params = new URLSearchParams({
    api: '1',
    destination,
    travelmode: 'driving'
  });
  if (originLat != null && originLng != null) {
    params.set('origin', `${originLat},${originLng}`);
  }
  return `https://www.google.com/maps/dir/?${params.toString()}`;
}

export const SITAJIR_CCTV_URL = 'https://sdakotapalembang.higertech.com/Home/TabelMonitoring';

/**
 * Tingkat kepercayaan laporan sesuai B1:
 * - Ditinjau pengelola (is_verified)
 * - Beberapa warga melaporkan (3+ laporan dalam radius 200 m & 60 menit)
 * - Belum diverifikasi
 */
export function getReportTrustLabel(report, allReports = []) {
  if (!report) return { label: 'Belum diverifikasi', badgeClass: 'bg-slate-600 text-white' };
  if (report.is_verified) {
    return { label: 'Ditinjau pengelola', badgeClass: 'bg-emerald-600 text-white' };
  }
  const repTime = new Date(report.created_at).getTime();
  const nearbyCluster = allReports.filter((other) => {
    if (!other) return false;
    const dtMin = Math.abs(new Date(other.created_at).getTime() - repTime) / 60000;
    if (dtMin > 60) return false;
    return haversineKm(report.latitude, report.longitude, other.latitude, other.longitude) <= 0.2;
  });
  if (nearbyCluster.length >= 3) {
    return { label: 'Beberapa warga melaporkan', badgeClass: 'bg-blue-600 text-white' };
  }
  return { label: 'Belum diverifikasi', badgeClass: 'bg-slate-600 text-white' };
}
