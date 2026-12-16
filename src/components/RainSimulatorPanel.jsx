import React from 'react';
import { CloudLightning, Waves, RotateCcw } from 'lucide-react';

export default function RainSimulatorPanel({
  isSimMode,
  durationHours,
  intensityMm,
  musiHighTide,
  summary,
  onEnterSimMode,
  onExitSimMode,
  onChangeDuration,
  onChangeIntensity,
  onToggleTide,
  onSyncLiveWeather
}) {
  if (!isSimMode) {
    return (
      <div className="fixed bottom-16 left-3 sm:bottom-4 sm:left-1/2 sm:-translate-x-1/2 z-20">
        <button
          type="button"
          onClick={onEnterSimMode}
          aria-label="Buka Mode Simulasi Hujan (1–3 Jam)"
          className="min-h-[44px] min-w-[44px] flex items-center gap-1.5 sm:gap-2 bg-slate-900/95 hover:bg-slate-800 text-white px-3.5 sm:px-4 py-2.5 rounded-full shadow-xl border border-slate-700 text-xs font-bold transition"
        >
          <CloudLightning className="w-4 h-4 text-amber-400 shrink-0" />
          <span className="sm:hidden">Simulasi</span>
          <span className="hidden sm:inline">Buka Mode Simulasi Hujan (1–3 Jam)</span>
        </button>
      </div>
    );
  }

  const totalMm = durationHours * intensityMm;

  return (
    <section className="fixed bottom-16 left-2 right-2 sm:bottom-4 sm:left-1/2 sm:right-auto sm:-translate-x-1/2 z-20 sm:w-[440px] max-w-[calc(100vw-16px)] bg-white/95 backdrop-blur-md border-2 border-amber-400 shadow-xl rounded-2xl overflow-hidden">
      <div className="px-3.5 py-2 bg-gradient-to-r from-amber-600 to-orange-600 text-white flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <CloudLightning className="w-4 h-4 text-amber-100 shrink-0" />
          <span className="text-xs font-bold truncate">Mode Simulasi (Contoh Skenario)</span>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-red-600 text-white">
            {summary.flood} Potensi Tinggi
          </span>
          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-200 text-slate-900">
            {summary.watch} Waspada
          </span>
          <button
            type="button"
            onClick={onExitSimMode}
            title="Kembali ke kondisi terkini"
            className="min-h-[44px] min-w-[44px] sm:min-h-[28px] sm:min-w-[28px] flex items-center justify-center gap-1 px-2.5 py-1 rounded-lg bg-slate-900/80 hover:bg-slate-900 text-white text-[10px] font-bold"
          >
            <RotateCcw className="w-3 h-3" />
            <span className="hidden sm:inline">Terkini</span>
          </button>
        </div>
      </div>

      <div className="p-3.5 space-y-2.5 text-xs">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1">
            <span className="text-[11px] font-semibold text-slate-500 mr-1">Durasi:</span>
            {[1, 2, 3].map((hr) => (
              <button
                key={hr}
                type="button"
                onClick={() => onChangeDuration(hr)}
                className={`min-h-[44px] min-w-[44px] sm:min-h-[28px] sm:min-w-[36px] px-2.5 py-1 rounded-lg text-[11px] font-bold transition ${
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
            className="min-h-[44px] sm:min-h-[28px] px-1 text-[11px] font-semibold text-blue-600 hover:text-blue-800 underline"
          >
            Pakai prakiraan cuaca
          </button>
        </div>

        <div>
          <div className="flex items-center justify-between text-[11px] mb-1">
            <span className="font-semibold text-slate-600">
              Intensitas: <strong className="text-slate-900">{intensityMm} mm/jam</strong>
            </span>
            <span className="font-bold text-blue-700">Total Akumulasi: {totalMm} mm</span>
          </div>
          <input
            type="range"
            min="0"
            max="50"
            step="5"
            aria-label="Intensitas hujan simulasi mm per jam"
            value={intensityMm}
            onChange={(e) => onChangeIntensity(Number(e.target.value))}
            className="w-full accent-amber-600 cursor-pointer h-1.5 bg-slate-200 rounded-lg"
          />
          <div className="flex justify-between text-[10px] text-slate-400 mt-0.5">
            <span>Nol (0)</span>
            <span>Sedang (15)</span>
            <span>Lebat (30)</span>
            <span>Ekstrem (50)</span>
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-slate-100">
          <label className="flex items-center gap-1.5 cursor-pointer text-[11px] font-semibold text-slate-700">
            <input
              type="checkbox"
              checked={musiHighTide}
              onChange={(e) => onToggleTide(e.target.checked)}
              className="w-3.5 h-3.5 accent-amber-600 rounded"
            />
            <Waves className="w-3.5 h-3.5 text-sky-600" />
            <span>Sungai Musi Pasang</span>
          </label>
          <button
            type="button"
            onClick={onExitSimMode}
            className="text-[11px] font-bold text-slate-700 hover:text-slate-900 underline"
          >
            Kembali ke kondisi terkini
          </button>
        </div>
      </div>
    </section>
  );
}
