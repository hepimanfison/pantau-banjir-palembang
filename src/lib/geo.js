export const PALEMBANG_CENTER = [-2.9761, 104.7754];
export const PALEMBANG_ZOOM = 13;

export const RISK_STYLE_MAP = {
  high: { color: '#ef4444', fillColor: '#ef4444', fillOpacity: 0.25, weight: 2, label: 'Risiko Tinggi' },
  medium: { color: '#f97316', fillColor: '#f97316', fillOpacity: 0.20, weight: 2, label: 'Risiko Sedang' },
  low: { color: '#eab308', fillColor: '#eab308', fillOpacity: 0.15, weight: 2, label: 'Risiko Rendah' }
};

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
  { id: 'fac-rsmh', name: 'RSUP Dr. Mohammad Hoesin Palembang', type: 'hospital', lat: -2.9711, lng: 104.7597, address: 'Jl. Jend. Sudirman KM 3.5, Sekip Jaya', info: 'IGD 24 Jam & RS Rujukan Utama Sumsel' },
  { id: 'fac-bari', name: 'RSUD Palembang BARI', type: 'hospital', lat: -3.0100, lng: 104.7700, address: 'Jl. Panca Usaha No. 1, 5 Ulu', info: 'IGD 24 Jam Seberang Ulu' },
  { id: 'fac-charitas', name: 'RS Charitas KM 7 (RS Myria)', type: 'hospital', lat: -2.9399, lng: 104.7270, address: 'Jl. Kolonel H. Burlian KM 7, Sukarami', info: 'IGD 24 Jam Koridor Utara' },
  { id: 'fac-posko-agung', name: 'Posko Evakuasi Masjid Agung Palembang', type: 'evac', lat: -2.9879, lng: 104.7603, address: 'Jl. Jend. Sudirman, 19 Ilir', info: 'Posko Siaga BPBD & Titik Kumpul' }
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
