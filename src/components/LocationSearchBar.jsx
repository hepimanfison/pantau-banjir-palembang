import React, { useState, useMemo, useRef, useEffect } from 'react';
import { Search, MapPin, X, Loader2, Navigation } from 'lucide-react';
import {
  HISTORICAL_HOTSPOTS,
  HEALTH_AND_EVAC_FACILITIES,
  PALEMBANG_LANDMARKS
} from '../lib/geo';

const LOCAL_PLACES = [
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
    sub: `${hs.subDas} • Titik Rawan Historis`,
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

export default function LocationSearchBar({ onSelectDestination, onToast }) {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [searchingOnline, setSearchingOnline] = useState(false);
  const [onlineResults, setOnlineResults] = useState([]);
  const boxRef = useRef(null);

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
    if (!q) return LOCAL_PLACES.slice(0, 5);
    return LOCAL_PLACES.filter(
      (item) =>
        item.name.toLowerCase().includes(q) ||
        item.sub.toLowerCase().includes(q)
    ).slice(0, 6);
  }, [query]);

  const handleOnlineSearch = async (e) => {
    if (e) e.preventDefault();
    const q = query.trim();
    if (!q) return;

    if (localMatches.length > 0 && q.length < 4) {
      handlePick(localMatches[0]);
      return;
    }

    setSearchingOnline(true);
    setOpen(true);
    try {
      const url = `https://nominatim.openstreetmap.org/search?format=json&limit=5&countrycodes=id&viewbox=104.65,-3.10,104.88,-2.85&bounded=1&q=${encodeURIComponent(
        `${q}, Palembang`
      )}`;
      const res = await fetch(url, {
        headers: { Accept: 'application/json' }
      });
      if (!res.ok) throw new Error('Gagal mencari alamat');
      const data = await res.json();
      const mapped = (data || []).map((row, idx) => ({
        id: `osm-${row.place_id || idx}`,
        name: row.display_name.split(',')[0],
        sub: row.display_name.split(',').slice(1, 3).join(', ').trim() || 'Kota Palembang',
        lat: Number(Number(row.lat).toFixed(6)),
        lng: Number(Number(row.lon).toFixed(6)),
        kind: 'Peta'
      }));
      setOnlineResults(mapped);
      if (mapped.length === 0 && localMatches.length === 0 && onToast) {
        onToast(`Lokasi "${q}" tidak ditemukan di area Palembang.`, 'warning');
      }
    } catch {
      if (onToast) onToast('Pencarian alamat online sedang sibuk, pilih dari saran lokasi.', 'warning');
    } finally {
      setSearchingOnline(false);
    }
  };

  const handlePick = (item) => {
    setQuery(item.name);
    setOpen(false);
    setOnlineResults([]);
    onSelectDestination(item);
  };

  const combinedResults = useMemo(() => {
    const seen = new Set();
    const merged = [];
    for (const item of [...localMatches, ...onlineResults]) {
      const key = `${item.lat.toFixed(3)},${item.lng.toFixed(3)}`;
      if (!seen.has(key)) {
        seen.add(key);
        merged.push(item);
      }
    }
    return merged.slice(0, 8);
  }, [localMatches, onlineResults]);

  return (
    <div ref={boxRef} className="relative w-full sm:w-[230px] md:w-[260px]">
      <form onSubmit={handleOnlineSearch} className="relative flex items-center">
        <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 pointer-events-none" />
        <input
          type="text"
          value={query}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            setQuery(e.target.value);
            setOnlineResults([]);
            setOpen(true);
          }}
          placeholder="Cari tujuan di Palembang..."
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
          <div className="max-h-60 overflow-y-auto custom-scrollbar divide-y divide-slate-100">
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
                    <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 shrink-0">
                      {item.kind}
                    </span>
                  </div>
                  <p className="text-[10px] text-slate-500 truncate">{item.sub}</p>
                </div>
              </button>
            ))}

            {query.trim().length >= 3 && (
              <button
                type="button"
                onClick={handleOnlineSearch}
                className="w-full text-left px-3 py-2 bg-slate-50 hover:bg-blue-50 text-[11px] font-semibold text-blue-700 flex items-center gap-1.5"
              >
                <Navigation className="w-3.5 h-3.5" />
                <span>Cari alamat "{query.trim()}" di peta Palembang</span>
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
