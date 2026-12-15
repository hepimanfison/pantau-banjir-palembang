import React, { useState } from 'react';
import { CloudRain, RefreshCw, ChevronUp, ChevronDown, AlertTriangle } from 'lucide-react';
import { getWeatherAlertStatus } from '../lib/weather';

export default function WeatherWidget({ weather, onRefresh }) {
  const [collapsed, setCollapsed] = useState(false);
  const alertInfo = getWeatherAlertStatus(weather.todayMm);

  return (
    <section className="fixed top-[84px] right-3 z-20 w-[272px] max-w-[calc(100vw-24px)] bg-white/95 backdrop-blur-md border border-slate-200/80 shadow-lg rounded-2xl overflow-hidden">
      <div className="px-3.5 py-2.5 bg-gradient-to-r from-sky-50 to-blue-50/70 border-b border-slate-100 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <CloudRain className="w-4 h-4 text-blue-600" />
          <span className="text-xs font-bold text-slate-800">Cuaca Palembang</span>
        </div>
        <div className="flex items-center gap-1">
          <span
            className={`text-[10px] font-semibold px-1.5 py-0.5 rounded-full border ${
              weather.source === 'live'
                ? 'bg-emerald-100 text-emerald-700 border-emerald-200'
                : 'bg-amber-100 text-amber-800 border-amber-200'
            }`}
          >
            {weather.source === 'live' ? 'Live API' : 'Simulasi'}
          </span>
          <button
            type="button"
            onClick={onRefresh}
            title="Muat Ulang Data Cuaca"
            className="p-1 rounded-lg hover:bg-white text-slate-500 hover:text-blue-600 transition"
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            className="p-1 rounded-lg hover:bg-white text-slate-500 transition"
          >
            {collapsed ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>

      {!collapsed && (
        <div className="p-3.5 space-y-3">
          <div className={`px-2.5 py-1.5 rounded-xl text-xs font-bold flex items-center gap-2 border ${alertInfo.classes}`}>
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{alertInfo.label}</span>
          </div>

          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="bg-slate-50 rounded-xl p-2 border border-slate-100">
              <p className="text-[10px] text-slate-500">Saat Ini</p>
              <p className="text-sm font-extrabold text-slate-900 mt-0.5">{weather.currentMm} mm</p>
            </div>
            <div className="bg-slate-50 rounded-xl p-2 border border-slate-100">
              <p className="text-[10px] text-slate-500">Peluang 3 Jam</p>
              <p className="text-sm font-extrabold text-blue-600 mt-0.5">{weather.prob3h}%</p>
            </div>
            <div className="bg-slate-50 rounded-xl p-2 border border-slate-100">
              <p className="text-[10px] text-slate-500">Hari Ini</p>
              <p className="text-sm font-extrabold text-slate-900 mt-0.5">{weather.todayMm} mm</p>
            </div>
          </div>

          {weather.bmkgAlerts?.length > 0 && (
            <div className="bg-red-50 border border-red-200 rounded-xl p-2.5 text-[11px] text-red-800">
              <p className="font-bold">Peringatan Dini BMKG (Sumsel):</p>
              <p className="mt-0.5 line-clamp-2">{weather.bmkgAlerts[0].title}</p>
            </div>
          )}

          <p className="text-[10px] text-slate-400 text-right">{weather.updatedAt}</p>
        </div>
      )}
    </section>
  );
}
