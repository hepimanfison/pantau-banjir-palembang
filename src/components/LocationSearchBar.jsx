import React, { useState, useMemo, useRef, useEffect } from 'react';
import { Search, MapPin, X, Loader2, Crosshair } from 'lucide-react';
import {
  HISTORICAL_HOTSPOTS,
  HEALTH_AND_EVAC_FACILITIES,
  PALEMBANG_LANDMARKS
} from '../lib/geo';

// Fungsi, bukan konstanta: titik dari berita bisa masuk setelah halaman terbuka
const tempatLokal = () => [
  ...PALEMBANG_LANDMARKS.map((p) => ({
    id: p.id,
    name: p.name,
    sub: p.area,
    lat: p.lat,
    lng: p.lng,
    kind: 'Landmark'
  })),
  ...HISTORICAL_HOTSPOTS.map((hs) => ({
    id: hs.id,
    name: hs.name,
    sub: `${hs.subDas} • Titik Rawan`,
    lat: hs.lat,
    lng: hs.lng,
    kind: 'Rawan'
  })),
  ...HEALTH_AND_EVAC_FACILITIES.map((f) => ({
    id: f.id,
    name: f.name,
    sub: f.address,
    lat: f.lat,
    lng: f.lng,
    kind: f.type === 'hospital' ? 'Faskes' : 'Posko'
  }))
];

function createSessionToken() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return `sess-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function parseCoordinatesOrMapsUrl(text) {
  const raw = text.trim();
  const urlMatch = raw.match(/(?:@|q=)(-?\d+\.\d+)\s*,\s*(-?\d+\.\d+)/);
  if (urlMatch) {
    const lat = Number(urlMatch[1]);
    const lng = Number(urlMatch[2]);
    if (lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180) {
      return { lat: Number(lat.toFixed(6)), lng: Number(lng.toFixed(6)), label: `Koordinat (${lat.toFixed(4)}, ${lng.toFixed(4)})` };
    }
  }
  const plainMatch = raw.match(/^(-?\d+\.\d+)\s*,\s*(-?\d+\.\d+)$/);
  if (plainMatch) {
    const lat = Number(plainMatch[1]);
    const lng = Number(plainMatch[2]);
    if (lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180) {
      return { lat: Number(lat.toFixed(6)), lng: Number(lng.toFixed(6)), label: `Koordinat (${lat.toFixed(4)}, ${lng.toFixed(4)})` };
    }
  }
  return null;
}

export default function LocationSearchBar({ onSelectDestination, onPickOnMap, onToast }) {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [searchingOnline, setSearchingOnline] = useState(false);
  const [onlineResults, setOnlineResults] = useState([]);
  const boxRef = useRef(null);
  const abortRef = useRef(null);
  const sessionTokenRef = useRef(createSessionToken());

  useEffect(() => {
    const handleOutside = (e) => {
      if (boxRef.current && !boxRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const localMatches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return tempatLokal().slice(0, 5);
    return tempatLokal().filter(
      (item) =>
        item.name.toLowerCase().includes(q) ||
        item.sub.toLowerCase().includes(q)
    ).slice(0, 4);
  }, [query]);

  const parsedCoord = useMemo(() => parseCoordinatesOrMapsUrl(query), [query]);

  const fetchOnlinePlaces = async (rawQuery, signal, { allowNominatim = false } = {}) => {
    const q = rawQuery.trim();
    if (q.length < 2) {
      setOnlineResults([]);
      return;
    }

    setSearchingOnline(true);
    try {
      // 1. Coba Google Places API (New) via Cloudflare Pages Function (/api/places)
      try {
        const gRes = await fetch(
          `/api/places?action=autocomplete&q=${encodeURIComponent(q)}&session=${encodeURIComponent(sessionTokenRef.current)}`,
          { signal }
        );
        if (gRes.ok) {
          const gData = await gRes.json();
          if (gData?.ok && gData?.configured && Array.isArray(gData.suggestions) && gData.suggestions.length > 0) {
            setOnlineResults(gData.suggestions);
            return;
          }
        }
      } catch (err) {
        if (err?.name === 'AbortError') return;
        // Fallback ke OpenStreetMap jika /api/places belum dikonfigurasi
      }

      // 2. Fallback: Photon (Komoot) untuk fuzzy autocomplete area Palembang
      if (q.length < 3) {
        setOnlineResults([]);
        return;
      }
      const photonUrl = `https://photon.komoot.io/api/?q=${encodeURIComponent(q)}&lat=-2.9761&lon=104.7754&limit=6&bbox=104.60,-3.15,104.92,-2.82`;
      const pRes = await fetch(photonUrl, { signal });
      let results = [];

      if (pRes.ok) {
        const pData = await pRes.json();
        results = (pData.features || []).map((f, idx) => {
          const props = f.properties || {};
          const [lon, lat] = f.geometry?.coordinates || [104.7754, -2.9761];
          const subParts = [props.street, props.district, props.city || props.county].filter(Boolean);
          return {
            id: `photon-${props.osm_id || idx}-${idx}`,
            name: props.name || props.street || q,
            sub: subParts.join(', ') || 'Kota Palembang',
            lat: Number(Number(lat).toFixed(6)),
            lng: Number(Number(lon).toFixed(6)),
            kind: props.osm_value === 'hospital' ? 'Faskes' : 'OSM'
          };
        });
      }

      // 3. Fallback ke Nominatim HANYA saat pengguna menekan Enter (bukan saat autocomplete mengetik)
      if (allowNominatim && results.length < 2) {
        const cleanQ = q.toLowerCase().includes('palembang') ? q : `${q}, Palembang`;
        const nomUrl = `https://nominatim.openstreetmap.org/search?format=json&limit=5&countrycodes=id&viewbox=104.60,-3.15,104.92,-2.82&q=${encodeURIComponent(cleanQ)}`;
        const nRes = await fetch(nomUrl, {
          signal,
          headers: { Accept: 'application/json' }
        });
        if (nRes.ok) {
          const nData = await nRes.json();
          const nomMapped = (nData || []).map((row, idx) => ({
            id: `nom-${row.place_id || idx}`,
            name: row.display_name.split(',')[0],
            sub: row.display_name.split(',').slice(1, 3).join(', ').trim() || 'Kota Palembang',
            lat: Number(Number(row.lat).toFixed(6)),
            lng: Number(Number(row.lon).toFixed(6)),
            kind: 'OSM'
          }));
          results = [...results, ...nomMapped];
        }
      }

      setOnlineResults(results);
    } catch (err) {
      if (err?.name !== 'AbortError') {
        setOnlineResults([]);
      }
    } finally {
      setSearchingOnline(false);
    }
  };

  // Live debounced autocomplete saat user mengetik (tanpa Nominatim sesuai kebijakan OSM)
  useEffect(() => {
    const q = query.trim();
    if (!q || q.length < 2 || parsedCoord) {
      setOnlineResults([]);
      setSearchingOnline(false);
      return;
    }

    const timer = setTimeout(() => {
      if (abortRef.current) abortRef.current.abort();
      const ctrl = new AbortController();
      abortRef.current = ctrl;
      fetchOnlinePlaces(q, ctrl.signal, { allowNominatim: false });
    }, 350);

    return () => clearTimeout(timer);
  }, [query, parsedCoord]);

  const handlePick = async (item) => {
    setQuery(item.name);
    setOpen(false);

    if (item.placeId && (item.lat == null || item.lng == null)) {
      setSearchingOnline(true);
      try {
        const res = await fetch(
          `/api/places?action=details&placeId=${encodeURIComponent(item.placeId)}&session=${encodeURIComponent(sessionTokenRef.current)}`
        );
        const data = await res.json();
        sessionTokenRef.current = createSessionToken();
        if (data?.ok && data.lat != null && data.lng != null) {
          setOnlineResults([]);
          onSelectDestination({
            ...item,
            lat: data.lat,
            lng: data.lng,
            sub: data.address || item.sub
          });
          return;
        }
        if (onToast) onToast('Gagal mengambil koordinat lokasi dari Google Maps.', 'warning');
      } catch {
        if (onToast) onToast('Gagal mengambil detail lokasi.', 'warning');
      } finally {
        setSearchingOnline(false);
      }
      return;
    }

    setOnlineResults([]);
    onSelectDestination(item);
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (parsedCoord) {
      handlePick({
        id: 'coord-direct',
        name: parsedCoord.label,
        sub: 'Koordinat / Link Google Maps',
        lat: parsedCoord.lat,
        lng: parsedCoord.lng
      });
      return;
    }
    if (combinedResults.length > 0) {
      handlePick(combinedResults[0]);
      return;
    }
    if (query.trim().length >= 2) {
      if (abortRef.current) abortRef.current.abort();
      const ctrl = new AbortController();
      abortRef.current = ctrl;
      fetchOnlinePlaces(query, ctrl.signal, { allowNominatim: true });
      setOpen(true);
    } else if (onToast) {
      onToast('Ketik minimal 2 huruf nama tempat/jalan di Palembang.', 'info');
    }
  };

  const combinedResults = useMemo(() => {
    const seen = new Set();
    const merged = [];
    const prioritized = [...onlineResults, ...localMatches];
    for (const item of prioritized) {
      const key = item.placeId
        ? item.placeId
        : `${item.name.toLowerCase()}-${item.lat != null ? item.lat.toFixed(3) : ''}`;
      if (!seen.has(key)) {
        seen.add(key);
        merged.push(item);
      }
    }
    return merged.slice(0, 8);
  }, [localMatches, onlineResults]);

  const hasOsmResults = combinedResults.some((item) => item.kind === 'OSM');

  return (
    <div ref={boxRef} className="relative w-full sm:w-[240px] md:w-[270px]">
      <form onSubmit={handleSubmit} className="relative flex items-center">
        <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 pointer-events-none" />
        <input
          type="text"
          value={query}
          aria-label="Cari lokasi tujuan di Palembang"
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
          }}
          placeholder="Cari tempat, kantor, atau jalan..."
          className="w-full pl-8 pr-7 py-1.5 rounded-xl border border-slate-200 bg-slate-50/90 focus:bg-white focus:border-blue-400 focus:outline-none text-xs text-slate-800 placeholder:text-slate-400 transition"
        />
        {searchingOnline ? (
          <Loader2 className="w-3.5 h-3.5 text-blue-600 animate-spin absolute right-2.5" />
        ) : query ? (
          <button
            type="button"
            onClick={() => {
              setQuery('');
              setOnlineResults([]);
            }}
            aria-label="Hapus pencarian"
            className="absolute right-2 p-0.5 text-slate-400 hover:text-slate-600"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        ) : null}
      </form>

      {open && (
        <div className="absolute left-0 right-0 top-full mt-1.5 bg-white border border-slate-200 rounded-xl shadow-xl z-50 overflow-hidden">
          <div className="max-h-64 overflow-y-auto custom-scrollbar divide-y divide-slate-100">
            {parsedCoord && (
              <button
                type="button"
                onClick={() =>
                  handlePick({
                    id: 'coord-direct',
                    name: parsedCoord.label,
                    sub: 'Dari koordinat / link Google Maps',
                    lat: parsedCoord.lat,
                    lng: parsedCoord.lng
                  })
                }
                className="w-full text-left px-3 py-2.5 bg-blue-50 hover:bg-blue-100/80 transition flex items-start gap-2"
              >
                <MapPin className="w-3.5 h-3.5 text-blue-700 shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <p className="text-xs font-bold text-blue-900">Cek Radar di {parsedCoord.label}</p>
                  <p className="text-[10px] text-blue-700">Koordinat terdeteksi otomatis</p>
                </div>
              </button>
            )}

            {combinedResults.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => handlePick(item)}
                className="w-full text-left px-3 py-2 hover:bg-blue-50/70 transition flex items-start gap-2"
              >
                <MapPin className="w-3.5 h-3.5 text-blue-600 shrink-0 mt-0.5" />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="text-xs font-semibold text-slate-900 truncate">{item.name}</span>
                    <span
                      className={`text-[9px] font-bold px-1.5 py-0.5 rounded shrink-0 ${
                        item.kind === 'Google'
                          ? 'bg-blue-100 text-blue-700'
                          : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {item.kind}
                    </span>
                  </div>
                  <p className="text-[10px] text-slate-500 truncate">{item.sub}</p>
                </div>
              </button>
            ))}

            {!parsedCoord && query.trim().length >= 3 && !searchingOnline && combinedResults.length === 0 && (
              <div className="px-3 py-2.5 text-[11px] text-slate-500">
                Lokasi <strong>"{query.trim()}"</strong> belum ditemukan. Tekan Enter untuk pencarian lanjutan, tempel link Google Maps, atau pilih langsung di peta.
              </div>
            )}

            {hasOsmResults && (
              <div className="px-3 py-1 bg-slate-50/80 text-[9px] text-slate-400">
                Hasil pencarian peta: &copy; OpenStreetMap contributors
              </div>
            )}

            {onPickOnMap && (
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  onPickOnMap();
                }}
                className="w-full text-left px-3 py-2 bg-slate-50 hover:bg-blue-50 text-[11px] font-semibold text-blue-700 flex items-center gap-1.5"
              >
                <Crosshair className="w-3.5 h-3.5 shrink-0" />
                <span>Pilih titik tujuan langsung di peta</span>
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
