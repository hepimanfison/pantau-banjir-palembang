import React, { useState } from 'react';
import { CloudLightning, ChevronDown, ChevronUp, Waves } from 'lucide-react';

export default function RainSimulatorPanel({
  durationHours,
  intensityMm,
  musiHighTide,
  summary,
  onChangeDuration,
  onChangeIntensity,
  onToggleTide,
  onSyncLiveWeather
}) {
  const [minimized, setMinimized] = useState(
    () => typeof window !== 'undefined' && window.innerWidth < 640
  );
  const totalMm = durationHours * intensityMm;

  return (
    <section className="fixed bottom-16 left-2 right-2 sm:bottom-4 sm:left-1/2 sm:right-auto sm:-translate-x-1/2 z-20 sm:w-[430px] max-w-[calc(100vw-16px)] bg-white/95 backdrop-blur-md border border-slate-200/90 shadow-xl rounded-2xl overflow-hidden">
      <div className="px-3.5 py-2 bg-gradient-to-r from-slate-900 to-slate-800 text-white flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setMinimized((m) => !m)}
          className="flex items-center gap-2 min-w-0 text-left flex-1"
        >
          <CloudLightning className="w-4 h-4 text-amber-400 shrink-0" />
          <span className="text-xs font-bold truncate">Simulasi Hujan (1–3 Jam)</span>
        </button>
        <div className="flex items-center gap-1.5 shrink-0">
          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-red-500 text-white">
            {summary.flood} Rawan
          </span>
          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-400 text-slate-900">
            {summary.watch} Waspada
          </span>
          <button
            type="button"
            onClick={() => setMinimized((m) => !m)}
            className="p-1 rounded-lg hover:bg-white/10 text-slate-300"
            title="Lipat / Buka Simulator"
          >
            {minimized ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>

      {!minimized && (
        <div className="p-3.5 space-y-2.5 text-xs">
          {/* Duration & Quick Presets */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1">
              <span className="text-[11px] font-semibold text-slate-500 mr-1">Durasi:</span>
              {[1, 2, 3].map((hr) => (
                <button
                  key={hr}
                  type="button"
                  onClick={() => onChangeDuration(hr)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition ${
                    durationHours === hr
                      ? 'bg-blue-600 text-white shadow-sm'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {hr} Jam
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={onSyncLiveWeather}
              className="text-[11px] font-semibold text-blue-600 hover:text-blue-800 underline"
            >
              Pakai Cuaca Live
            </button>
          </div>

          {/* Intensity Slider */}
          <div>
            <div className="flex items-center justify-between text-[11px] mb-1">
              <span className="font-semibold text-slate-600">
                Intensitas: <strong className="text-slate-900">{intensityMm} mm/jam</strong>
              </span>
              <span className="font-bold text-blue-700">Total Akumulasi: {totalMm} mm</span>
            </div>
            <input
              type="range"
              min="5"
              max="50"
              step="5"
              value={intensityMm}
              onChange={(e) => onChangeIntensity(Number(e.target.value))}
              className="w-full accent-blue-600 cursor-pointer h-1.5 bg-slate-200 rounded-lg"
            />
            <div className="flex justify-between text-[10px] text-slate-400 mt-0.5">
              <span>Ringan (5)</span>
              <span>Sedang (15)</span>
              <span>Lebat (30)</span>
              <span>Ekstrem (50)</span>
            </div>
          </div>

          {/* Tide toggle + Disclaimer */}
          <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-slate-100">
            <label className="flex items-center gap-1.5 cursor-pointer text-[11px] font-semibold text-slate-700">
              <input
                type="checkbox"
                checked={musiHighTide}
                onChange={(e) => onToggleTide(e.target.checked)}
                className="w-3.5 h-3.5 accent-blue-600 rounded"
              />
              <Waves className="w-3.5 h-3.5 text-sky-600" />
              <span>Sungai Musi Pasang</span>
            </label>
            <span className="text-[10px] text-slate-400">Model indikatif 11 titik</span>
          </div>
        </div>
      )}
    </section>
  );
}
