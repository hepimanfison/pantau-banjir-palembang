import React, { useState, useEffect, useMemo } from 'react';
import {
  X, Route, Navigation, Search, AlertTriangle, MapPin, ExternalLink, Car, Loader2, ShieldAlert
} from 'lucide-react';
import {
  PALEMBANG_LANDMARKS,
  haversineKm,
  formatDistanceId,
  getSeverityMeta,
  getGoogleMapsDirectionsUrl,
  SAFETY_NOTICE
} from '../lib/geo';

// Jarak terdekat (km) dari titik P ke segmen garis A-B (proyeksi datar lokal, sangat akurat untuk skala kota)
function pointToSegmentKm(pLat, pLng, aLat, aLng, bLat, bLng) {
  const cosLat = Math.cos((pLat * Math.PI) / 180);
  const px = pLng * cosLat;
  const py = pLat;
  const ax = aLng * cosLat;
  const ay = aLat;
  const bx = bLng * cosLat;
  const by = bLat;

  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;
  let t = 0;
  if (lenSq > 1e-12) {
    t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lenSq));
  }
  const projLat = aLat + t * (bLat - aLat);
  const projLng = aLng + t * (bLng - aLng);
  return haversineKm(pLat, pLng, projLat, projLng);
}

function minDistanceToPolylineKm(lat, lng, coordsLatLng) {
  if (!coordsLatLng || coordsLatLng.length < 2) return Infinity;
  let best = Infinity;
  for (let i = 0; i < coordsLatLng.length - 1; i++) {
    const [aLat, aLng] = coordsLatLng[i];
    const [bLat, bLng] = coordsLatLng[i + 1];
    const d = pointToSegmentKm(lat, lng, aLat, aLng, bLat, bLng);
    if (d < best) best = d;
  }
  return best;
}

function makeSessionToken() {
  return typeof crypto !== 'undefined' && crypto.randomUUID
    ? crypto.randomUUID()
    : `sess-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function PlacePickerField({ label, value, onSelect, onUseGps, showGps, onToast }) {
  const [query, setQuery] = useState(value?.name || '');
  const [results, setResults] = useState([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [sessionToken, setSessionToken] = useState(() => makeSessionToken());
  const debounceRef = React.useRef(null);

  useEffect(() => {
    setQuery(value?.name || '');
  }, [value]);

  const handleSearch = (q) => {
    const clean = q.trim();
    if (debounceRef.current) clearTimeout(debounceRef.current);

    if (!clean) {
      setResults(PALEMBANG_LANDMARKS.slice(0, 6));
      setLoading(false);
      return;
    }

    const localHits = PALEMBANG_LANDMARKS.filter(
      (lm) =>
        lm.name.toLowerCase().includes(clean.toLowerCase()) ||
        lm.area.toLowerCase().includes(clean.toLowerCase())
    );
    setResults(localHits);

    if (clean.length < 2) {
      setLoading(false);
      return;
    }

    setLoading(true);
    debounceRef.current = setTimeout(async () => {
      try {
        const res = await fetch(
          `/api/places?action=autocomplete&q=${encodeURIComponent(clean)}&session=${encodeURIComponent(sessionToken)}`
        );
        if (res.ok) {
          const json = await res.json();
          if (Array.isArray(json?.suggestions) && json.suggestions.length > 0) {
            const gMapped = json.suggestions.map((s) => ({
              id: s.id || s.placeId,
              placeId: s.placeId,
              name: s.name,
              area: s.sub || 'Google Maps • Palembang',
              source: 'google'
            }));
            setResults([...gMapped, ...localHits].slice(0, 7));
            setLoading(false);
            return;
          }
        }
      } catch {
        // Fallback ke Photon OSM jika offline / error
      }

      try {
        const pRes = await fetch(
          `https://photon.komoot.io/api/?q=${encodeURIComponent(`${clean} Palembang`)}&lat=-2.9761&lon=104.7754&limit=5`
        );
        if (pRes.ok) {
          const pData = await pRes.json();
          const pMapped = (pData?.features || [])
            .map((f, idx) => {
              const [lng, lat] = f?.geometry?.coordinates || [];
              const p = f?.properties || {};
              if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
              return {
                id: `photon-${idx}-${lat}`,
                name: p.name || p.street || clean,
                area: [p.street, p.district, p.city].filter(Boolean).join(', ') || 'OpenStreetMap',
                lat: Number(lat.toFixed(6)),
                lng: Number(lng.toFixed(6)),
                source: 'osm'
              };
            })
            .filter(Boolean);
          if (pMapped.length) {
            setResults([...pMapped, ...localHits].slice(0, 7));
          }
        }
      } catch {
        // Tetap tampilkan localHits
      } finally {
        setLoading(false);
      }
    }, 250);
  };

  const handleChooseItem = async (item) => {
    setQuery(item.name);
    setOpen(false);

    if (item.source === 'google' && item.placeId && !Number.isFinite(item.lat)) {
      setLoading(true);
      try {
        const res = await fetch(
          `/api/places?action=details&placeId=${encodeURIComponent(item.placeId)}&session=${encodeURIComponent(sessionToken)}`
        );
        const data = await res.json();
        setSessionToken(makeSessionToken());
        if (data?.ok && Number.isFinite(Number(data.lat)) && Number.isFinite(Number(data.lng))) {
          onSelect({ name: item.name, lat: Number(data.lat), lng: Number(data.lng) });
        } else {
          onToast?.('Koordinat lokasi tidak ditemukan. Coba pilih saran lain.', 'warning');
        }
      } catch {
        onToast?.('Gagal mengambil detail lokasi dari Google Maps.', 'error');
      } finally {
        setLoading(false);
      }
      return;
    }

    onSelect({ name: item.name, lat: item.lat, lng: item.lng });
  };

  return (
    <div className="relative">
      <div className="flex items-center justify-between mb-1">
        <label className="text-xs font-bold text-slate-700">{label}</label>
        {showGps && (
          <button
            type="button"
            onClick={onUseGps}
            className="text-[11px] font-semibold text-blue-600 hover:underline inline-flex items-center gap-1"
          >
            <Navigation className="w-3 h-3" /> Pakai GPS Saya
          </button>
        )}
      </div>
      <div className="relative">
        <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={query}
          onFocus={() => {
            setOpen(true);
            if (!results.length) setResults(PALEMBANG_LANDMARKS.slice(0, 6));
          }}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
            handleSearch(e.target.value);
          }}
          placeholder="Ketik nama tempat, kantor, atau jalan..."
          className="w-full min-h-[44px] pl-9 pr-9 py-2 rounded-xl border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500"
        />
        {loading && (
          <Loader2 className="w-4 h-4 text-blue-500 animate-spin absolute right-3 top-1/2 -translate-y-1/2" />
        )}
      </div>

      {open && results.length > 0 && (
        <div className="mt-1.5 w-full bg-white border border-slate-200 rounded-xl shadow-lg max-h-56 overflow-y-auto">
          {results.map((item) => (
            <button
              key={item.id || `${item.lat}-${item.lng}`}
              type="button"
              onClick={() => handleChooseItem(item)}
              className="w-full text-left px-3 py-2.5 hover:bg-blue-50 border-b border-slate-100 last:border-b-0 transition"
            >
              <p className="text-xs font-semibold text-slate-900">{item.name}</p>
              {item.area && <p className="text-[10px] text-slate-500">{item.area}</p>}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export default function RouteCheckModal({
  isOpen,
  onClose,
  reports = [],
  hotspotEvaluations = [],
  userLocation = null,
  onToast
}) {
  const [origin, setOrigin] = useState(null);
  const [dest, setDest] = useState(null);
  const [checking, setChecking] = useState(false);
  const [routeResult, setRouteResult] = useState(null);

  useEffect(() => {
    if (!isOpen) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  useEffect(() => {
    if (isOpen && userLocation && !origin) {
      setOrigin({
        name: userLocation.label || 'Lokasi Saya Saat Ini',
        lat: userLocation.lat,
        lng: userLocation.lng
      });
    }
  }, [isOpen, userLocation, origin]);

  const handleUseGps = () => {
    if (!navigator.geolocation) {
      onToast?.('Browser tidak mendukung GPS. Pilih titik asal dari daftar.', 'warning');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setOrigin({
          name: 'Lokasi GPS Saya',
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6))
        });
        onToast?.('Titik asal diisi dari GPS Anda.', 'success');
      },
      () => onToast?.('Izin GPS dibatasi. Silakan ketik nama tempat asal.', 'warning'),
      { timeout: 6000 }
    );
  };

  const handleCheckRoute = async () => {
    if (!origin || !dest) {
      onToast?.('Pilih titik asal dan tujuan terlebih dahulu.', 'warning');
      return;
    }

    setChecking(true);
    let polyline = [
      [origin.lat, origin.lng],
      [dest.lat, dest.lng]
    ];
    let distanceKm = haversineKm(origin.lat, origin.lng, dest.lat, dest.lng);
    let durationMin = null;
    let routeSource = 'Garis koridor lurus (fallback)';

    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 5500);
      const url = `https://router.project-osrm.org/route/v1/driving/${origin.lng},${origin.lat};${dest.lng},${dest.lat}?overview=full&geometries=geojson`;
      const res = await fetch(url, { signal: ctrl.signal });
      clearTimeout(timer);
      if (res.ok) {
        const data = await res.json();
        const r = data?.routes?.[0];
        if (r?.geometry?.coordinates?.length >= 2) {
          polyline = r.geometry.coordinates.map(([lng, lat]) => [lat, lng]);
          distanceKm = Number((r.distance / 1000).toFixed(1));
          durationMin = Math.max(1, Math.round(r.duration / 60));
          routeSource = 'Rute jalan OpenStreetMap (OSRM)';
        }
      }
    } catch {
      // Gunakan fallback garis koridor lurus
    }

    const CORRIDOR_KM = 0.4; // 400 meter di sekitar sumbu jalur
    const activeReports = reports.filter((r) => r.status === 'active');

    const reportsOnRoute = activeReports
      .map((r) => ({
        ...r,
        distToRouteKm: minDistanceToPolylineKm(r.latitude, r.longitude, polyline)
      }))
      .filter((r) => r.distToRouteKm <= CORRIDOR_KM)
      .sort((a, b) => a.distToRouteKm - b.distToRouteKm);

    const hotspotsOnRoute = hotspotEvaluations
      .map((hs) => ({
        ...hs,
        distToRouteKm: minDistanceToPolylineKm(hs.lat, hs.lng, polyline)
      }))
      .filter((hs) => hs.distToRouteKm <= CORRIDOR_KM)
      .sort((a, b) => a.distToRouteKm - b.distToRouteKm);

    setRouteResult({
      origin,
      dest,
      distanceKm,
      durationMin,
      routeSource,
      reportsOnRoute,
      hotspotsOnRoute,
      checkedAt: new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }) + ' WIB'
    });
    setChecking(false);
  };

  const gmapsDirUrl = useMemo(() => {
    if (!origin || !dest) return '';
    return getGoogleMapsDirectionsUrl(origin.lat, origin.lng, dest.lat, dest.lng, dest.name);
  }, [origin, dest]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl max-h-[90vh] flex flex-col border border-slate-200 overflow-hidden">
        <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-blue-600/30 border border-blue-400/40 flex items-center justify-center">
              <Route className="w-4 h-4 text-cyan-300" />
            </div>
            <div>
              <h2 className="text-sm sm:text-base font-bold leading-tight">Cek Koridor Rute (Asal → Tujuan)</h2>
              <p className="text-[11px] text-slate-300">
                Periksa laporan genangan &amp; titik rawan dalam radius 400 m di sepanjang jalur
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup Cek Koridor Rute"
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg hover:bg-white/10 text-slate-300 hover:text-white transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <PlacePickerField
              label="Titik Asal"
              value={origin}
              onSelect={setOrigin}
              onUseGps={handleUseGps}
              showGps
              onToast={onToast}
            />
            <PlacePickerField
              label="Titik Tujuan"
              value={dest}
              onSelect={setDest}
              onToast={onToast}
            />
          </div>

          <button
            type="button"
            onClick={handleCheckRoute}
            disabled={checking || !origin || !dest}
            className="w-full min-h-[44px] py-2.5 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs sm:text-sm font-bold flex items-center justify-center gap-2 shadow-sm transition"
          >
            {checking ? <Loader2 className="w-4 h-4 animate-spin" /> : <Route className="w-4 h-4" />}
            {checking ? 'Memeriksa jalur Palembang...' : 'Periksa Koridor Rute'}
          </button>

          {routeResult && (
            <div className="space-y-3 pt-1">
              {/* Ringkasan Rute */}
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-bold text-slate-900">
                    {routeResult.origin.name} → {routeResult.dest.name}
                  </p>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Jarak ~{routeResult.distanceKm} km
                    {routeResult.durationMin ? ` (normal ~${routeResult.durationMin} menit)` : ''} • {routeResult.routeSource} • Dicek {routeResult.checkedAt}
                  </p>
                </div>
                {gmapsDirUrl && (
                  <a
                    href={gmapsDirUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[36px] px-3 py-1.5 rounded-xl bg-white border border-slate-200 hover:bg-blue-50 text-blue-700 text-xs font-bold inline-flex items-center gap-1.5"
                  >
                    Buka di Google Maps <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                )}
              </div>

              {/* Laporan Warga Aktif di Koridor */}
              <div className="space-y-2">
                <h3 className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4 text-red-600" />
                  Laporan Warga Aktif di Koridor ({routeResult.reportsOnRoute.length})
                </h3>
                {routeResult.reportsOnRoute.length === 0 ? (
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600">
                    Belum ada laporan genangan warga aktif dalam radius 400 m dari rute ini. <strong>Ini bukan jaminan jalur bebas genangan</strong> — tetap pantau kondisi jalan secara langsung.
                  </div>
                ) : (
                  routeResult.reportsOnRoute.map((rep) => {
                    const meta = getSeverityMeta(rep.severity, rep.status);
                    return (
                      <div key={rep.id} className="p-3 rounded-xl bg-red-50/70 border border-red-200 space-y-1">
                        <div className="flex items-start justify-between gap-2">
                          <span className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                            <MapPin className="w-3.5 h-3.5 text-red-600 shrink-0" />
                            {rep.location_name}
                          </span>
                          <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0 ${meta.badgeClass}`}>
                            {rep.water_depth_cm} cm
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-700">
                          Jarak dari jalur: <strong>{formatDistanceId(rep.distToRouteKm)}</strong>
                          {rep.description ? ` • ${rep.description}` : ''}
                        </p>
                      </div>
                    );
                  })
                )}
              </div>

              {/* Titik Rawan Historis di Koridor */}
              <div className="space-y-2">
                <h3 className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                  <Car className="w-4 h-4 text-amber-600" />
                  Titik Rawan Historis Sepanjang Jalur ({routeResult.hotspotsOnRoute.length})
                </h3>
                {routeResult.hotspotsOnRoute.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    Tidak melintasi titik rawan yang terdata dalam radius 400 m. Ini bukan jaminan bebas genangan.
                  </p>
                ) : (
                  routeResult.hotspotsOnRoute.map((hs) => (
                    <div key={hs.id} className="p-3 rounded-xl bg-white border border-slate-200 space-y-1">
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-xs font-bold text-slate-900">{hs.name}</span>
                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0 ${hs.eval.bgClass}`}>
                          {hs.eval.label}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500">
                        Jarak dari jalur: {formatDistanceId(hs.distToRouteKm)} • {hs.passability.shortLabel}
                      </p>
                      {hs.altRoute && (
                        <p className="text-[11px] text-blue-700">Alternatif: {hs.altRoute}</p>
                      )}
                    </div>
                  ))
                )}
              </div>

              {/* Catatan Keselamatan */}
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-[11px] text-amber-950 flex items-start gap-2">
                <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
                <span>{SAFETY_NOTICE}</span>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
