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
export function evaluateHotspotRisk(
  hotspot,
  durationHours,
  intensityMmPerHour,
  musiHighTide,
  ageMinutes = 0,
  explicitRainMm = null,
  upcomingPeak = null
) {
  const isSim = explicitRainMm === null && isValidNum(durationHours) && isValidNum(intensityMmPerHour);
  const simDur = isSim ? Math.max(1, Number(durationHours)) : 1;
  const totalRainMm = explicitRainMm !== null
    ? explicitRainMm
    : (isSim ? Number((simDur * intensityMmPerHour).toFixed(1)) : null);

  const base1hThreshold = hotspot.tidalSensitive && musiHighTide
    ? Math.round(hotspot.thresholdMm * 0.72)
    : hotspot.thresholdMm;

  // Samakan satuan perbandingan: bila simulasi > 1 jam, skalakan ambang akumulasi N jam
  // (kurva IDF sederhana: 1 jam = 1.0x, 2 jam = 1.6x, 3 jam = 2.1x) agar mm/N jam dibandingkan dengan mm/N jam
  const durationScale = simDur === 1 ? 1 : 1 + (simDur - 1) * 0.6;
  const effectiveThreshold = isSim ? Math.round(base1hThreshold * durationScale) : base1hThreshold;
  const unitLabel = isSim ? `${simDur} jam` : '1 jam';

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
      base1hThreshold,
      unitLabel,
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
      base1hThreshold,
      unitLabel,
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
      base1hThreshold,
      unitLabel,
      totalRainMm
    };
  }

  // Mode terkini: cek puncak hujan 3–12 jam ke depan agar titik tidak tampak hijau polos saat hujan diprakirakan siang/malam
  if (!isSim && upcomingPeak && Number.isFinite(upcomingPeak.peakMm)) {
    const peakHit = upcomingPeak.peakMm >= base1hThreshold * 0.5 || upcomingPeak.max3hSum >= base1hThreshold * 0.65 || (upcomingPeak.peakMm >= 5 && upcomingPeak.peakProb >= 70);
    if (peakHit) {
      return {
        level: 'upcoming',
        forecastLevel: 'nanti',
        label: `Nanti (${upcomingPeak.peakHour})`,
        color: '#6366f1',
        bgClass: 'bg-indigo-100 text-indigo-800 border border-indigo-300',
        effectiveThreshold,
        base1hThreshold,
        unitLabel,
        totalRainMm,
        upcomingPeak
      };
    }
  }

  return {
    level: 'safe',
    forecastLevel,
    label: 'Belum ada indikasi',
    color: '#10b981',
    bgClass: 'bg-emerald-500 text-white',
    effectiveThreshold,
    base1hThreshold,
    unitLabel,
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
  {
    id: 'fac-rsmh',
    name: 'RSUP Dr. Mohammad Hoesin Palembang',
    type: 'hospital',
    statusType: 'permanent',
    statusLabel: 'Faskes Permanen',
    lat: -2.9663,
    lng: 104.7498,
    address: 'Jl. Jend. Sudirman KM 3.5, Sekip Jaya',
    info: 'IGD 24 Jam & RS Rujukan Utama Sumsel (koordinat terverifikasi OSM).'
  },
  {
    id: 'fac-bari',
    name: 'RSUD Palembang BARI',
    type: 'hospital',
    statusType: 'permanent',
    statusLabel: 'Faskes Permanen',
    lat: -3.0100,
    lng: 104.7700,
    address: 'Jl. Panca Usaha No. 1, 5 Ulu',
    info: 'IGD 24 Jam Seberang Ulu (faskes tetap beroperasi harian).'
  },
  {
    id: 'fac-charitas',
    name: 'RS Charitas KM 7 (RS Myria)',
    type: 'hospital',
    statusType: 'permanent',
    statusLabel: 'Faskes Permanen',
    lat: -2.9399,
    lng: 104.7270,
    address: 'Jl. Kolonel H. Burlian KM 7, Sukarami',
    info: 'IGD 24 Jam Koridor Utara (koordinat terverifikasi OSM).'
  },
  {
    id: 'fac-posko-agung',
    name: 'Titik Kumpul / Posko Masjid Agung Palembang',
    type: 'evac',
    statusType: 'temporary',
    statusLabel: 'Posko Sementara (Cek Status Aktif)',
    lat: -2.9879,
    lng: 104.7603,
    address: 'Jl. Jend. Sudirman, 19 Ilir',
    info: 'Titik kumpul / posko siaga — status keaktifan mengikuti penetapan BPBD/Pemkot saat kejadian banjir. Konfirmasi ke 112 sebelum menuju lokasi.'
  }
];

// Geometri alur sungai utama Kota Palembang — Sumber: © OpenStreetMap contributors
export const RIVERS_GEOJSON = {"type":"FeatureCollection","features":[{"type":"Feature","properties":{"name":"Sungai Musi (OpenStreetMap)","width":5,"source":"© OpenStreetMap contributors"},"geometry":{"type":"LineString","coordinates":[[104.67206,-3.03429],[104.6738,-3.03481],[104.67443,-3.03452],[104.67762,-3.03207],[104.68001,-3.03031],[104.6816,-3.02861],[104.6828,-3.02644],[104.68566,-3.02365],[104.68914,-3.0211],[104.69171,-3.01912],[104.69437,-3.01766],[104.69727,-3.01677],[104.69964,-3.01616],[104.70268,-3.01562],[104.70482,-3.01531],[104.70679,-3.01504],[104.70875,-3.01521],[104.71024,-3.01547],[104.71145,-3.01567],[104.71405,-3.016],[104.71608,-3.01642],[104.71777,-3.01704],[104.72094,-3.0188],[104.72353,-3.0201],[104.72634,-3.02187],[104.72877,-3.0231],[104.7306,-3.02404],[104.73261,-3.02471],[104.73572,-3.02537],[104.73769,-3.02531],[104.73996,-3.02498],[104.74265,-3.02329],[104.74542,-3.01983],[104.74717,-3.01715],[104.74824,-3.01482],[104.74843,-3.01441],[104.74921,-3.01201],[104.75052,-3.00615],[104.75202,-3.00257],[104.75292,-3.00043],[104.75403,-2.99923],[104.75479,-2.99841],[104.75915,-2.99536],[104.76816,-2.98785],[104.77017,-2.98629],[104.77209,-2.98491],[104.77361,-2.98399],[104.77606,-2.98283],[104.77865,-2.98232],[104.78087,-2.98234],[104.78571,-2.98298],[104.79206,-2.98414],[104.7963,-2.9851],[104.80069,-2.98566],[104.80329,-2.98545],[104.80404,-2.98538],[104.80731,-2.98484],[104.81329,-2.98593],[104.81771,-2.98645],[104.82116,-2.98686],[104.82752,-2.98706],[104.83208,-2.98723],[104.83446,-2.98701],[104.8375,-2.98588],[104.84014,-2.98447],[104.84193,-2.98356],[104.84382,-2.98242],[104.84553,-2.98148],[104.8485,-2.97971],[104.85076,-2.9781],[104.85356,-2.97614],[104.85436,-2.97548],[104.85636,-2.97446],[104.85853,-2.97194],[104.86141,-2.96694],[104.86302,-2.96177],[104.86457,-2.95648],[104.86469,-2.95617],[104.86579,-2.95337],[104.86723,-2.95151],[104.86924,-2.95009],[104.87049,-2.94968],[104.87233,-2.94932],[104.87645,-2.9499],[104.87933,-2.95048]]}},{"type":"Feature","properties":{"name":"Sungai Sekanak (OpenStreetMap)","width":2.8,"source":"© OpenStreetMap contributors"},"geometry":{"type":"MultiLineString","coordinates":[[[104.71823,-2.98538],[104.71924,-2.98505],[104.72001,-2.98481],[104.72138,-2.98437],[104.72214,-2.98407],[104.72258,-2.98389],[104.72328,-2.98412],[104.72376,-2.98494],[104.72474,-2.98519],[104.72612,-2.98571],[104.72739,-2.98513],[104.7295,-2.98392],[104.73017,-2.98316],[104.7303,-2.98263],[104.73093,-2.98136],[104.73125,-2.98131],[104.73301,-2.98162],[104.73464,-2.98171],[104.73595,-2.98151],[104.73737,-2.98104],[104.73866,-2.98037],[104.7395,-2.98028],[104.74093,-2.98027],[104.74173,-2.98031],[104.74292,-2.98051],[104.74411,-2.98063],[104.74587,-2.98131],[104.74641,-2.98136],[104.74664,-2.98123],[104.74743,-2.98049],[104.74785,-2.98035],[104.74834,-2.98072],[104.74905,-2.98119],[104.74941,-2.98171],[104.74975,-2.98203],[104.75023,-2.98214],[104.75033,-2.98235],[104.75028,-2.98268],[104.75025,-2.98302],[104.75037,-2.98326],[104.75106,-2.9839],[104.7524,-2.98533],[104.75305,-2.98615],[104.75371,-2.98726],[104.75437,-2.98867],[104.75474,-2.98936],[104.75532,-2.99007],[104.75571,-2.99056],[104.75596,-2.99141],[104.75708,-2.9939],[104.75741,-2.99477]],[[104.71135,-2.97808],[104.71154,-2.97809],[104.71165,-2.97828],[104.71178,-2.97897],[104.71187,-2.97922],[104.71195,-2.97961],[104.71209,-2.97988],[104.71237,-2.98048],[104.71252,-2.98057],[104.71255,-2.98082],[104.71277,-2.9811],[104.71302,-2.98133],[104.71335,-2.98163],[104.71362,-2.98207],[104.7142,-2.98303],[104.71439,-2.98351],[104.71455,-2.98366],[104.71471,-2.98381],[104.71479,-2.98401],[104.71487,-2.98424],[104.71504,-2.98443],[104.71503,-2.98463],[104.71507,-2.9848],[104.71523,-2.98493],[104.71557,-2.98527],[104.71623,-2.98551],[104.71658,-2.98563],[104.71682,-2.98574],[104.71693,-2.98577],[104.71708,-2.98571],[104.71728,-2.98557],[104.71776,-2.98553],[104.71793,-2.98547],[104.71809,-2.98542],[104.71823,-2.98538]]]}},{"type":"Feature","properties":{"name":"Sungai Ogan (OpenStreetMap)","width":3.5,"source":"© OpenStreetMap contributors"},"geometry":{"type":"LineString","coordinates":[[104.77543,-3.05986],[104.77554,-3.05867],[104.77554,-3.05702],[104.77623,-3.05498],[104.77743,-3.05305],[104.77807,-3.05158],[104.77869,-3.0502],[104.77892,-3.04882],[104.77907,-3.0468],[104.77895,-3.04537],[104.77858,-3.04393],[104.77814,-3.0421],[104.7775,-3.04027],[104.77686,-3.03839],[104.77609,-3.03656],[104.77545,-3.03523],[104.77478,-3.03401],[104.77403,-3.03254],[104.77375,-3.03051],[104.77322,-3.02879],[104.77221,-3.02685],[104.77114,-3.02529],[104.77008,-3.02431],[104.76898,-3.0237],[104.76753,-3.02284],[104.7663,-3.02225],[104.76495,-3.02201],[104.76322,-3.02199],[104.76124,-3.02202],[104.76009,-3.02225],[104.75884,-3.02225],[104.75784,-3.02212],[104.75686,-3.02182],[104.75606,-3.02093],[104.7552,-3.01997],[104.75417,-3.01866],[104.7536,-3.01739],[104.7527,-3.016],[104.75163,-3.01471],[104.75037,-3.01335],[104.74921,-3.01201]]}},{"type":"Feature","properties":{"name":"Sungai Komering (OpenStreetMap)","width":3.5,"source":"© OpenStreetMap contributors"},"geometry":{"type":"LineString","coordinates":[[104.84338,-3.05901],[104.84447,-3.05749],[104.84577,-3.05612],[104.84676,-3.05532],[104.84796,-3.0545],[104.8491,-3.05391],[104.85029,-3.05351],[104.8514,-3.0533],[104.85253,-3.05332],[104.85354,-3.05357],[104.85494,-3.05422],[104.85636,-3.05445],[104.85812,-3.05444],[104.8598,-3.05418],[104.8613,-3.05371],[104.86289,-3.05298],[104.86372,-3.05227],[104.86422,-3.05145],[104.86438,-3.05063],[104.86428,-3.0496],[104.86392,-3.04869],[104.86312,-3.04737],[104.86234,-3.04584],[104.86119,-3.04386],[104.86045,-3.04239],[104.85963,-3.04065],[104.85881,-3.03931],[104.85807,-3.0386],[104.85731,-3.03818],[104.85622,-3.03806],[104.85515,-3.03819],[104.85389,-3.03862],[104.85197,-3.03952],[104.85052,-3.03982],[104.84937,-3.03995],[104.84796,-3.03996],[104.84609,-3.03982],[104.84442,-3.03952],[104.84315,-3.03903],[104.84207,-3.03835],[104.84095,-3.0375],[104.83982,-3.03618],[104.83892,-3.0349],[104.83749,-3.03253],[104.83678,-3.03064],[104.83635,-3.02918],[104.8361,-3.02781],[104.83588,-3.02543],[104.83572,-3.02354],[104.83563,-3.0217],[104.83565,-3.01969],[104.83575,-3.01728],[104.83603,-3.01575],[104.83642,-3.0142],[104.83734,-3.01206],[104.83813,-3.01016],[104.83863,-3.00847],[104.83896,-3.00596],[104.83915,-3.00405],[104.83923,-3.00186],[104.83908,-2.99946],[104.83861,-2.99785],[104.83804,-2.9965],[104.83699,-2.99462],[104.83612,-2.99282],[104.83554,-2.99101],[104.83446,-2.98701]]}},{"type":"Feature","properties":{"name":"Sungai Keramasan (OpenStreetMap)","width":2.8,"source":"© OpenStreetMap contributors"},"geometry":{"type":"LineString","coordinates":[[104.72706,-3.05954],[104.72737,-3.05917],[104.72761,-3.05892],[104.72789,-3.05875],[104.72833,-3.05864],[104.73005,-3.05817],[104.73146,-3.0576],[104.73199,-3.05729],[104.73233,-3.057],[104.7333,-3.05596],[104.73423,-3.05447],[104.73523,-3.0518],[104.73614,-3.0477],[104.73632,-3.04653],[104.73703,-3.04182],[104.73734,-3.03904],[104.73762,-3.03647],[104.7388,-3.03169],[104.73965,-3.02892],[104.73976,-3.02753],[104.73996,-3.02498]]}}]};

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
  if (level === 'upcoming') {
    return {
      label: 'Pantau hujan nanti — tetap cek kondisi jalan',
      shortLabel: 'Pantau hujan nanti',
      badgeClass: 'bg-indigo-50 text-indigo-800 border-indigo-200',
      dotColor: '#6366f1'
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
