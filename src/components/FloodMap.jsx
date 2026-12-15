import React, { useEffect, useRef } from 'react';
import L from 'leaflet';
import {
  PALEMBANG_CENTER,
  PALEMBANG_ZOOM,
  RISK_STYLE_MAP,
  HEALTH_AND_EVAC_FACILITIES,
  RIVERS_GEOJSON,
  getSeverityMeta
} from '../lib/geo';

function escapeHtml(str) {
  return String(str || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

export default function FloodMap({
  reports,
  riskLayers,
  layerVisibility,
  basemap,
  selectedReportId,
  flyTarget,
  isPickMode,
  onSelectReport,
  onMapPick
}) {
  const mapRef = useRef(null);
  const containerRef = useRef(null);
  const groupsRef = useRef({});
  const baseLayersRef = useRef({});
  const pickModeRef = useRef(isPickMode);
  const onMapPickRef = useRef(onMapPick);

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
      osm: L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; OpenStreetMap contributors',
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
    baseLayersRef.current.osm.addTo(map);

    groupsRef.current = {
      risk: L.layerGroup().addTo(map),
      rivers: L.layerGroup(),
      facilities: L.layerGroup(),
      reports: L.layerGroup().addTo(map)
    };

    // Static rivers
    L.geoJSON(RIVERS_GEOJSON, {
      style: (f) => ({ color: '#0284c7', weight: f?.properties?.width || 3, opacity: 0.85 }),
      onEachFeature: (f, lyr) => {
        lyr.bindPopup(`<div style="font-size:12px;font-weight:700;color:#0369a1;">${escapeHtml(f.properties.name)}</div>`);
      }
    }).addTo(groupsRef.current.rivers);

    // Static health facilities & evac posts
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
      L.marker([fac.lat, fac.lng], { icon })
        .bindPopup(`<div style="min-width:180px;"><div style="font-size:10px;font-weight:700;color:${bg};text-transform:uppercase;">${isHosp ? 'Fasilitas Kesehatan' : 'Posko Evakuasi'}</div><div style="font-size:12px;font-weight:700;margin-top:2px;">${escapeHtml(fac.name)}</div><div style="font-size:11px;color:#475569;margin-top:2px;">${escapeHtml(fac.address)}</div><div style="font-size:11px;margin-top:4px;">${escapeHtml(fac.info)}</div></div>`)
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

  // Switch basemap
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    Object.entries(baseLayersRef.current).forEach(([key, layer]) => {
      if (key === basemap) {
        if (!map.hasLayer(layer)) layer.addTo(map);
        layer.bringToBack();
      } else if (map.hasLayer(layer)) {
        map.removeLayer(layer);
      }
    });
  }, [basemap]);

  // Toggle layers visibility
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

  // Render Risk Polygons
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
            const desc = f?.properties?.desc || `Zona rawan banjir historis (${cfg.label}).`;
            lyr.bindPopup(`<div><div style="font-size:10px;font-weight:700;color:${cfg.color};text-transform:uppercase;">${cfg.label}</div><div style="font-size:12px;font-weight:700;">${escapeHtml(title)}</div><div style="font-size:11px;color:#475569;margin-top:3px;">${escapeHtml(desc)}</div></div>`);
          }
        }).addTo(grp);
      } catch {
        // Ignore invalid GeoJSON
      }
    });
  }, [riskLayers]);

  // Render Flood Report Markers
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
      marker.addTo(grp);
    });
  }, [reports, selectedReportId, onSelectReport]);

  // FlyTo trigger
  useEffect(() => {
    if (mapRef.current && flyTarget) {
      mapRef.current.flyTo([flyTarget.lat, flyTarget.lng], flyTarget.zoom || 15, { duration: 0.9 });
    }
  }, [flyTarget]);

  return (
    <div
      ref={containerRef}
      className={`fixed inset-0 w-full h-screen z-[1] ${isPickMode ? 'map-pick-cursor' : ''}`}
      aria-label="Peta Pemantauan Banjir Kota Palembang"
    />
  );
}
