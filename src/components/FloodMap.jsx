import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import {
  PALEMBANG_CENTER,
  PALEMBANG_ZOOM,
  RISK_STYLE_MAP,
  HEALTH_AND_EVAC_FACILITIES,
  RIVERS_GEOJSON,
  HISTORICAL_HOTSPOTS,
  HOTSPOT_THRESHOLD_META,
  teksSumber,
  SAFETY_NOTICE,
  SITAJIR_CCTV_URL,
  evaluateHotspotRisk,
  getHotspotPassability,
  getGoogleMapsDirectionsUrl,
  getSeverityMeta
} from '../lib/geo';

function escapeHtml(str) {
  return String(str || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

const BATAS_TUNGGU_PETA_MS = 7000;

/** Pasang peta dasar pertama; kalau tidak ada gambar yang masuk, coba yang berikutnya. */
export function pasangPetaDasar(map, kandidat, lapor, batasMs = BATAS_TUNGGU_PETA_MS) {
  let timer = null;
  let lepas = () => {};
  const coba = (ke) => {
    const layer = kandidat[ke];
    const terakhir = ke === kandidat.length - 1;
    let gagal = 0;
    const berhasil = () => {
      lepas();
      lapor(ke === 0 ? 'ok' : 'cadangan');
    };
    const menyerah = () => {
      if (terakhir) {
        // Tetap dipantau: kalau koneksi pulih, pesan gagal hilang sendiri
        lapor('gagal');
        return;
      }
      lepas();
      map.removeLayer(layer);
      coba(ke + 1);
    };
    const salah = () => {
      gagal += 1;
      if (gagal === 4) menyerah();
    };
    lepas = () => {
      clearTimeout(timer);
      layer.off('tileload', berhasil);
      layer.off('tileerror', salah);
    };
    layer.on('tileload', berhasil);
    layer.on('tileerror', salah);
    timer = setTimeout(menyerah, batasMs);
    layer.addTo(map);
    layer.bringToBack();
  };
  coba(0);
  return () => lepas();
}

export default function FloodMap({
  reports,
  riskLayers,
  versiTitik,
  layerVisibility,
  basemap,
  selectedReportId,
  flyTarget,
  isPickMode,
  userLocation,
  isSimMode,
  simDuration,
  simIntensity,
  musiHighTide,
  nilaiHujan,
  weatherAgeMinutes,
  onSelectReport,
  onMapPick,
  onOpenAbout
}) {
  const mapRef = useRef(null);
  const containerRef = useRef(null);
  const groupsRef = useRef({});
  const baseLayersRef = useRef({});
  const pickModeRef = useRef(isPickMode);
  const onMapPickRef = useRef(onMapPick);
  const [petaDasarStatus, setPetaDasarStatus] = useState('ok'); // 'ok' | 'cadangan' | 'gagal'
  const [cobaLagi, setCobaLagi] = useState(0);

  pickModeRef.current = isPickMode;
  onMapPickRef.current = onMapPick;

  useEffect(() => {
    if (mapRef.current || !containerRef.current) return;

    const map = L.map(containerRef.current, {
      center: PALEMBANG_CENTER,
      zoom: PALEMBANG_ZOOM,
      zoomControl: true
    });

    baseLayersRef.current = {
      // Alamat resmi tanpa subdomain a/b/c, dan Referer wajib menurut kebijakan tile OSM
      osm: L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; OpenStreetMap contributors',
        referrerPolicy: 'strict-origin-when-cross-origin',
        maxZoom: 19
      }),
      topo: L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}', {
        attribution: 'Tiles &copy; Esri World Topo',
        maxZoom: 19
      }),
      satellite: L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', {
        attribution: 'Tiles &copy; Esri World Imagery',
        maxZoom: 19
      })
    };

    groupsRef.current = {
      risk: L.layerGroup().addTo(map),
      rivers: L.layerGroup(),
      facilities: L.layerGroup(),
      hotspots: L.layerGroup().addTo(map),
      reports: L.layerGroup().addTo(map),
      userRadius: L.layerGroup().addTo(map)
    };

    L.geoJSON(RIVERS_GEOJSON, {
      style: (f) => ({ color: '#0284c7', weight: f?.properties?.width || 3, opacity: 0.85 }),
      onEachFeature: (f, lyr) => {
        const src = f?.properties?.source || '© OpenStreetMap contributors';
        lyr.bindPopup(`<div style="font-family:Inter,sans-serif;min-width:170px;"><div style="font-size:12px;font-weight:700;color:#0369a1;">${escapeHtml(f.properties.name)}</div><div style="font-size:10px;color:#64748b;margin-top:3px;">Geometri alur sungai • Sumber: ${escapeHtml(src)}</div></div>`);
      }
    }).addTo(groupsRef.current.rivers);

    HEALTH_AND_EVAC_FACILITIES.forEach((fac) => {
      const isHosp = fac.type === 'hospital';
      const bg = isHosp ? '#059669' : '#7c3aed';
      const svg = isHosp
        ? '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2.5"><path d="M12 6v12"/><path d="M6 12h12"/></svg>'
        : '<svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2.2"><path d="M3 20h18L12 4z"/></svg>';
      const icon = L.divIcon({
        className: '',
        html: `<div class="facility-marker-pin" style="background:${bg};">${svg}</div>`,
        iconSize: [30, 30],
        iconAnchor: [15, 15]
      });
      const gmaps = getGoogleMapsDirectionsUrl(null, null, fac.lat, fac.lng, fac.name);
      const isPerm = fac.statusType !== 'temporary' && isHosp;
      const statusBadge = isPerm
        ? `<span style="display:inline-block;font-size:9px;font-weight:800;padding:2px 6px;border-radius:999px;background:#ecfdf5;color:#047857;border:1px solid #a7f3d0;">FASKES PERMANEN</span>`
        : `<span style="display:inline-block;font-size:9px;font-weight:800;padding:2px 6px;border-radius:999px;background:#fef3c7;color:#92400e;border:1px solid #fcd34d;">POSKO SEMENTARA • CEK STATUS AKTIF</span>`;
      L.marker([fac.lat, fac.lng], { icon })
        .bindPopup(`<div style="min-width:210px;max-width:260px;font-family:Inter,sans-serif;"><div style="margin-bottom:4px;">${statusBadge}</div><div style="font-size:12px;font-weight:700;color:#0f172a;">${escapeHtml(fac.name)}</div><div style="font-size:11px;color:#475569;margin-top:2px;">${escapeHtml(fac.address)}</div><div style="font-size:11px;color:#334155;margin-top:4px;line-height:1.4;">${escapeHtml(fac.info)}</div><a href="${gmaps}" target="_blank" rel="noopener noreferrer" style="display:inline-block;margin-top:6px;font-size:11px;font-weight:700;color:#2563eb;text-decoration:underline;">Buka Rute di Google Maps &rarr;</a></div>`)
        .addTo(groupsRef.current.facilities);
    });

    map.on('click', (e) => {
      if (pickModeRef.current && onMapPickRef.current) {
        onMapPickRef.current(Number(e.latlng.lat.toFixed(6)), Number(e.latlng.lng.toFixed(6)));
      }
    });

    mapRef.current = map;
    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const layers = baseLayersRef.current;
    Object.values(layers).forEach((layer) => map.removeLayer(layer));
    setPetaDasarStatus('ok');
    // Jika peta pilihan tidak mengirim satu gambar pun, pindah ke penyedia lain supaya layar tidak kosong
    return pasangPetaDasar(map, [layers[basemap], basemap === 'osm' ? layers.topo : layers.osm], setPetaDasarStatus);
  }, [basemap, cobaLagi]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    Object.entries(layerVisibility).forEach(([key, visible]) => {
      const grp = groupsRef.current[key];
      if (!grp) return;
      if (visible && !map.hasLayer(grp)) grp.addTo(map);
      if (!visible && map.hasLayer(grp)) map.removeLayer(grp);
    });
  }, [layerVisibility]);

  useEffect(() => {
    const grp = groupsRef.current.risk;
    if (!grp) return;
    grp.clearLayers();
    riskLayers.forEach((layer) => {
      if (!layer.is_active || !layer.geojson_data) return;
      const cfg = RISK_STYLE_MAP[layer.risk_level] || RISK_STYLE_MAP.medium;
      try {
        L.geoJSON(layer.geojson_data, {
          style: () => ({
            color: cfg.color,
            fillColor: cfg.fillColor,
            fillOpacity: cfg.fillOpacity,
            weight: cfg.weight,
            dashArray: '4 4'
          }),
          onEachFeature: (f, lyr) => {
            const title = f?.properties?.name || layer.layer_name;
            const desc = f?.properties?.desc || `Layer dari pengelola (${cfg.label}).`;
            const sourceText = f?.properties?.source || layer.source || 'Perkiraan kawasan historis (bukan batas resmi RT/RW atau BPBD)';
            lyr.bindPopup(`<div style="font-family:Inter,sans-serif;min-width:200px;max-width:255px;"><div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-bottom:3px;"><span style="font-size:10px;font-weight:700;color:${cfg.color};text-transform:uppercase;">${cfg.label}</span><span style="font-size:9px;font-weight:700;padding:1px 6px;border-radius:999px;background:#f1f5f9;color:#475569;border:1px solid #cbd5e1;">Batas zona ilustratif</span></div><div style="font-size:12px;font-weight:700;color:#0f172a;">${escapeHtml(title)}</div><div style="font-size:11px;color:#475569;margin-top:3px;line-height:1.4;">${escapeHtml(desc)}</div><div style="font-size:10px;color:#64748b;margin-top:5px;padding-top:4px;border-top:1px solid #e2e8f0;">Sumber: ${escapeHtml(sourceText)}</div></div>`);
          }
        }).addTo(grp);
      } catch {}
    });
  }, [riskLayers]);

  // Render Historical Flood Hotspots: terpisah antara mode Terkini vs mode Simulasi (A1/A2/A3)
  useEffect(() => {
    const grp = groupsRef.current.hotspots;
    if (!grp) return;
    grp.clearLayers();

    HISTORICAL_HOTSPOTS.forEach((hs) => {
      const evalRes = isSimMode
        ? evaluateHotspotRisk(hs, simDuration, simIntensity, musiHighTide)
        : evaluateHotspotRisk(hs, null, null, false, weatherAgeMinutes, nilaiHujan);

      const passability = getHotspotPassability(hs.estDepthCm, evalRes.level);
      const gmaps = getGoogleMapsDirectionsUrl(null, null, hs.lat, hs.lng, hs.name);
      const isAlert = evalRes.level === 'flood';

      const marker = L.circleMarker([hs.lat, hs.lng], {
        radius: isAlert ? 11 : 8,
        color: isSimMode ? '#0f172a' : '#ffffff',
        weight: 2.5,
        dashArray: isSimMode ? '4 3' : null,
        fillColor: evalRes.color,
        fillOpacity: isAlert ? 0.95 : 0.85
      });

      const simTag = isSimMode
        ? '<span style="font-size:9px;font-weight:800;padding:2px 6px;border-radius:999px;background:#fef3c7;color:#92400e;border:1px solid #f59e0b;">SIMULASI</span>'
        : '<span style="font-size:9px;font-weight:700;padding:2px 6px;border-radius:999px;background:#f1f5f9;color:#475569;">Prakiraan Terkini</span>';

      const tidalNote = isSimMode && hs.tidalSensitive && musiHighTide ? ' (termasuk faktor pasang Musi)' : '';
      const compareLine = `${evalRes.keterangan}${tidalNote}`;
      const sumberHtml = hs.sumber?.url
        ? `<a href="${hs.sumber.url}" target="_blank" rel="noopener noreferrer" style="color:#1d4ed8;text-decoration:underline;">${escapeHtml(teksSumber(hs))}</a>`
        : escapeHtml(teksSumber(hs));

      marker.bindPopup(`
        <div style="font-family:Inter,sans-serif;min-width:230px;max-width:275px;">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;margin-bottom:5px;">
            <span style="font-size:10px;font-weight:700;text-transform:uppercase;color:${evalRes.color};">${escapeHtml(evalRes.label)}</span>
            ${simTag}
          </div>
          <div style="font-size:12px;font-weight:700;color:#0f172a;">${escapeHtml(hs.name)}</div>
          <div style="margin-top:5px;padding:4px 7px;border-radius:8px;background:#f8fafc;border:1px solid #e2e8f0;font-size:10px;font-weight:700;color:${passability.dotColor};">
            ${escapeHtml(passability.label)}
          </div>
          <div style="font-size:11px;color:#475569;margin-top:5px;"><strong>Penyebab:</strong> ${escapeHtml(hs.cause)}</div>
          ${hs.estDepthCm ? `<div style="font-size:11px;color:#475569;margin-top:4px;"><strong>Kedalaman yang pernah diberitakan:</strong> ${escapeHtml(hs.estDepthCm)}</div>` : ''}
          <div style="font-size:11px;color:#475569;margin-top:4px;">${sumberHtml}</div>
          ${hs.altRoute ? `<div style="font-size:11px;color:#0369a1;margin-top:4px;"><strong>Saran umum (belum tentu bebas genangan):</strong> ${escapeHtml(hs.altRoute)}</div>` : ''}
          ${hs.sitajirCctv ? `
          <div style="margin-top:6px;padding:5px 7px;border-radius:8px;background:#eff6ff;border:1px solid #bfdbfe;">
            <a href="${SITAJIR_CCTV_URL}" target="_blank" rel="noopener noreferrer" style="font-size:10px;font-weight:700;color:#1d4ed8;text-decoration:underline;display:inline-block;">Lihat CCTV di SITAJIR (${escapeHtml(hs.sitajirCctv)}) &rarr;</a>
            <div style="font-size:9px;color:#475569;margin-top:2px;">Dikelola pihak lain (PUPR Palembang). Ketersediaan video tidak dijamin.</div>
          </div>` : ''}
          <div style="font-size:10px;color:#64748b;margin-top:5px;line-height:1.35;">${escapeHtml(SAFETY_NOTICE)}</div>
          <div style="font-size:10px;color:#64748b;margin-top:6px;padding-top:5px;border-top:1px solid #e2e8f0;">
            <div>${escapeHtml(compareLine)}</div>
            ${isSimMode ? `<div style="margin-top:2px;">Sumber ambang: <em>${escapeHtml(HOTSPOT_THRESHOLD_META.sumber_ambang)}</em></div>` : '<div style="margin-top:2px;">Perkiraan model cuaca (GFS), bukan pengamatan di lokasi.</div>'}
          </div>
          <div style="display:flex;align-items:center;justify-content:space-between;margin-top:6px;gap:8px;">
            <button type="button" data-open-about="1" style="font-size:10px;font-weight:700;color:#0f172a;text-decoration:underline;background:none;border:none;padding:0;cursor:pointer;">Penjelasan metode</button>
            <a href="${gmaps}" target="_blank" rel="noopener noreferrer" style="font-size:10px;font-weight:700;color:#2563eb;text-decoration:underline;white-space:nowrap;">Google Maps &rarr;</a>
          </div>
        </div>
      `);
      marker.on('popupopen', (e) => {
        const btn = e.popup.getElement()?.querySelector('[data-open-about="1"]');
        if (btn && onOpenAbout) btn.onclick = () => onOpenAbout();
      });
      marker.addTo(grp);
    });
  // versiTitik menandai isi HISTORICAL_HOTSPOTS berubah
  }, [versiTitik, isSimMode, simDuration, simIntensity, musiHighTide, nilaiHujan, weatherAgeMinutes]);

  useEffect(() => {
    const grp = groupsRef.current.reports;
    if (!grp) return;
    grp.clearLayers();
    reports.forEach((rep) => {
      const meta = getSeverityMeta(rep.severity, rep.status);
      const isReceded = rep.status === 'receded';
      const size = rep.id === selectedReportId ? 36 : 30;
      const pulse = !isReceded && rep.severity === 'high' ? `<span class="flood-pulse" style="background:${meta.hex};"></span>` : '';
      const recededTag = isReceded ? '<span class="receded-badge-label">Sudah Surut</span>' : '';

      const icon = L.divIcon({
        className: '',
        html: `<div class="flood-marker-pin" style="width:${size}px;height:${size}px;background:${meta.hex};${isReceded ? 'opacity:0.72;' : ''}">${pulse}${recededTag}<span style="color:#fff;font-size:10px;font-weight:800;">${rep.water_depth_cm}</span></div>`,
        iconSize: [size, size],
        iconAnchor: [size / 2, size / 2]
      });

      const marker = L.marker([rep.latitude, rep.longitude], { icon });
      marker.on('click', () => onSelectReport(rep.id, true));
      marker.on('popupopen', (e) => {
        const btn = e.popup.getElement()?.querySelector('[data-open-about="1"]');
        if (btn && onOpenAbout) btn.onclick = () => onOpenAbout();
      });
      marker.addTo(grp);
    });
  }, [reports, selectedReportId, onSelectReport]);

  // Render User Position & 2 km Proximity Radius
  useEffect(() => {
    const grp = groupsRef.current.userRadius;
    if (!grp) return;
    grp.clearLayers();
    if (!userLocation) return;

    const { lat, lng, label } = userLocation;
    L.circle([lat, lng], {
      radius: 2000,
      color: '#2563eb',
      fillColor: '#3b82f6',
      fillOpacity: 0.08,
      weight: 2,
      dashArray: '6 6'
    }).addTo(grp);

    const userIcon = L.divIcon({
      className: '',
      html: `<div style="position:relative;width:20px;height:20px;display:flex;align-items:center;justify-content:center;"><span class="flood-pulse" style="background:#2563eb;"></span><span style="width:14px;height:14px;border-radius:9999px;background:#2563eb;border:2.5px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,0.3);"></span></div>`,
      iconSize: [20, 20],
      iconAnchor: [10, 10]
    });
    L.marker([lat, lng], { icon: userIcon })
      .bindPopup(`<div style="font-size:12px;font-weight:700;color:#1d4ed8;">${escapeHtml(label || 'Posisi Anda')} (Radius Pantau 2 km)</div>`)
      .addTo(grp);
  }, [userLocation]);

  // className wadah harus tetap: kalau React menulis ulang, kelas milik Leaflet (leaflet-container)
  // ikut terhapus dan semua gambar peta menciut jadi lebar 0 (layar kosong, tinggal titik).
  useEffect(() => {
    containerRef.current?.classList.toggle('map-pick-cursor', isPickMode);
  }, [isPickMode]);

  useEffect(() => {
    if (mapRef.current && flyTarget) {
      mapRef.current.flyTo([flyTarget.lat, flyTarget.lng], flyTarget.zoom || 15, { duration: 0.9 });
    }
  }, [flyTarget]);

  return (
    <>
      <div
        ref={containerRef}
        className="fixed inset-0 w-full h-screen z-[1]"
        aria-label="Peta Pemantauan Banjir Kota Palembang"
      />
      {petaDasarStatus === 'gagal' && (
        <div role="alert" className="fixed left-3 right-3 top-1/2 -translate-y-1/2 sm:left-1/2 sm:right-auto sm:-translate-x-1/2 sm:w-80 z-[2] bg-white border border-amber-300 shadow-lg rounded-2xl p-3.5 text-xs text-slate-700 space-y-2">
          <p><strong>Gambar peta belum bisa dimuat.</strong> Koneksi mungkin lambat atau server peta terblokir di jaringan Anda. {isPickMode ? 'Batalkan lalu pakai tombol "Gunakan GPS" untuk mengisi lokasi.' : 'Titik yang tampil tetap benar.'}</p>
          <button type="button" onClick={() => setCobaLagi((n) => n + 1)} className="min-h-[44px] px-4 rounded-xl bg-blue-600 text-white font-bold">
            Muat ulang peta
          </button>
        </div>
      )}
    </>
  );
}
