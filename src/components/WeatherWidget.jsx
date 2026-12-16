import React, { useState } from 'react';
import {
  CloudRain,
  RefreshCw,
  ChevronUp,
  ChevronDown,
  AlertTriangle,
  ExternalLink,
  Clock,
  Waves
} from 'lucide-react';
import { getWeatherAlertStatus, getWeatherAgeMinutes } from '../lib/weather';
import { classifyBmkgAlertRegion } from '../lib/bmkgRegion';

function formatBmkgTime(dateStr) {
  if (!dateStr) return '';
  const parsed = new Date(dateStr);
  if (Number.isNaN(parsed.getTime())) return dateStr;
  return parsed.toLocaleString('id-ID', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit'
  }) + ' WIB';
}

export default function WeatherWidget({ weather, onRefresh, topOffset = 116 }) {
  const [collapsed, setCollapsed] = useState(
    () => typeof window !== 'undefined' && window.innerWidth < 640
  );
  const [bmkgExpanded, setBmkgExpanded] = useState(false);

  const isLive = weather.source === 'live';
  const ageMin = getWeatherAgeMinutes(weather);
  const isStale = ageMin !== null && ageMin > 60;
  const alertInfo = getWeatherAlertStatus(weather.todayMm, weather.source);

  // Filter peringatan BMKG yang belum melewati waktu expires
  const nowMs = Date.now();
  const bmkgAlerts = (weather.bmkgAlerts || []).filter((a) => {
    if (!a.expires) return true;
    const exp = Date.parse(a.expires);
    return !Number.isFinite(exp) || exp > nowMs;
  });

  const primaryAlert = bmkgAlerts[0];
  const regionInfo = classifyBmkgAlertRegion(bmkgAlerts);
  const affectsPalembang = regionInfo.affectsPalembang;
  const regionLabel = regionInfo.label;

  return (
    <section style={{ top: `${topOffset}px` }} className="fixed right-3 z-20 w-[316px] sm:w-[344px] max-w-[calc(100vw-24px)] bg-white/95 backdrop-blur-md border border-slate-200/80 shadow-lg rounded-2xl overflow-hidden">
      <div className="px-3 py-1.5 sm:px-3.5 sm:py-2 bg-gradient-to-r from-sky-50 to-blue-50/70 border-b border-slate-100 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setCollapsed((c) => !c)}
          className="flex items-center gap-1.5 text-left min-w-0 flex-1 min-h-[44px] sm:min-h-[32px]"
        >
          <CloudRain className="w-4 h-4 text-blue-600 shrink-0" />
          <span className="text-xs font-bold text-slate-800 whitespace-nowrap">Cuaca Palembang</span>
          {collapsed && (
            <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full border shrink-0 whitespace-nowrap ${alertInfo.classes}`}>
              {isLive && weather.currentMm !== null ? `${weather.currentMm} mm` : 'N/A'}
            </span>
          )}
        </button>
        <div className="flex items-center gap-1 shrink-0">
          {!collapsed && (
            <span
              className={`text-[9px] font-semibold px-1.5 py-0.5 rounded-full border whitespace-nowrap ${
                isLive
                  ? 'bg-sky-100 text-sky-800 border-sky-200'
                  : 'bg-slate-200 text-slate-700 border-slate-300'
              }`}
            >
              {isLive ? 'Model Prakiraan' : 'Tidak Tersedia'}
            </span>
          )}
          <button
            type="button"
            onClick={onRefresh}
            aria-label="Muat ulang data cuaca"
            title="Muat Ulang Data Cuaca"
            className="min-w-[44px] min-h-[44px] sm:min-w-[28px] sm:min-h-[28px] flex items-center justify-center p-1 rounded-lg hover:bg-white text-slate-500 hover:text-blue-600 transition"
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            aria-label={collapsed ? 'Buka panel cuaca' : 'Lipat panel cuaca'}
            className="min-w-[44px] min-h-[44px] sm:min-w-[28px] sm:min-h-[28px] flex items-center justify-center p-1 rounded-lg hover:bg-white text-slate-500 transition"
          >
            {collapsed ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>

      {collapsed && (primaryAlert || weather.bmkgStatus === 'stale') && (
        <button
          type="button"
          onClick={() => {
            setCollapsed(false);
            setBmkgExpanded(true);
          }}
          className={`w-full min-h-[44px] px-3 py-2 text-left text-[11px] border-t flex items-center justify-between gap-2 transition ${
            primaryAlert
              ? affectsPalembang
                ? 'bg-red-50 hover:bg-red-100/80 border-red-200 text-red-900'
                : 'bg-amber-50 hover:bg-amber-100/80 border-amber-200 text-amber-950'
              : 'bg-amber-50 hover:bg-amber-100/80 border-amber-200 text-amber-950'
          }`}
        >
          <div className="flex items-center gap-1.5 min-w-0">
            <AlertTriangle className={`w-3.5 h-3.5 shrink-0 ${affectsPalembang ? 'text-red-600' : 'text-amber-700'}`} />
            <span className="font-bold truncate">
              {primaryAlert ? `BMKG: ${regionLabel}` : 'Data BMKG belum diperbarui'}
            </span>
          </div>
          <span className="text-[10px] font-semibold underline shrink-0">Buka</span>
        </button>
      )}

      {!collapsed && (
        <div className="p-3.5 space-y-3 max-h-[calc(100vh-220px)] overflow-y-auto custom-scrollbar">
          <div className={`px-2.5 py-2 rounded-xl border ${alertInfo.classes}`}>
            <div className="text-xs font-bold flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{alertInfo.label}</span>
            </div>
            {isLive && weather.rainWindow && (
              <p className="text-[10px] font-medium mt-1 pl-6 opacity-90 leading-snug">
                {weather.rainWindow.peakMm > 0 || weather.rainWindow.peakProb >= 40
                  ? `Perkiraan pukul ${weather.rainWindow.windowLabel} • Peluang maks ${weather.rainWindow.peakProb}% (~${weather.rainWindow.peakMm} mm/jam di ${weather.rainWindow.peakHour})`
                  : `Peluang hujan maks hari ini ${weather.rainWindow.peakProb}% (sekitar ${weather.rainWindow.peakHour})`}
              </p>
            )}
          </div>

          {isLive ? (
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="bg-slate-50 rounded-xl p-2 border border-slate-100">
                <p className="text-[10px] text-slate-500">Saat Ini</p>
                <p className="text-sm font-extrabold text-slate-900 mt-0.5">
                  {weather.currentMm !== null ? `${weather.currentMm} mm` : '—'}
                </p>
              </div>
              <div className="bg-slate-50 rounded-xl p-2 border border-slate-100">
                <p className="text-[10px] text-slate-500">Peluang 3 Jam</p>
                <p className="text-sm font-extrabold text-blue-600 mt-0.5">
                  {weather.prob3h !== null ? `${weather.prob3h}%` : '—'}
                </p>
              </div>
              <div className="bg-slate-50 rounded-xl p-2 border border-slate-100">
                <p className="text-[10px] text-slate-500">Hari Ini</p>
                <p className="text-sm font-extrabold text-slate-900 mt-0.5">
                  {weather.todayMm !== null ? `${weather.todayMm} mm` : '—'}
                </p>
              </div>
            </div>
          ) : (
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-2.5 text-[11px] text-slate-600">
              Data cuaca tidak tersedia. Coba muat ulang atau cek langsung situs resmi BMKG.
            </div>
          )}

          {/* Indikator Pasang Surut Sungai Musi (Estimasi) */}
          {weather.musiTide && (
            <div
              className={`rounded-xl border p-2.5 text-[11px] space-y-1.5 ${
                weather.musiTide.rainOverlap
                  ? 'bg-orange-50 border-orange-300 text-orange-950'
                  : 'bg-cyan-50/70 border-cyan-200 text-slate-800'
              }`}
            >
              <div className="flex items-center justify-between gap-1.5">
                <span className="font-bold text-slate-900 flex items-center gap-1.5">
                  <Waves className="w-3.5 h-3.5 text-cyan-700 shrink-0" />
                  Pasang Sungai Musi
                </span>
                <span
                  className={`text-[9px] font-bold px-1.5 py-0.5 rounded-full border ${
                    weather.musiTide.trend === 'Mendekati Puncak Pasang'
                      ? 'bg-orange-200 text-orange-950 border-orange-300'
                      : weather.musiTide.trend === 'Sedang Naik'
                        ? 'bg-cyan-100 text-cyan-900 border-cyan-300'
                        : 'bg-white text-slate-600 border-slate-200'
                  }`}
                >
                  {weather.musiTide.trend}
                </span>
              </div>
              <p className="text-[11px] leading-snug">
                Estimasi puncak pasang: <strong>{weather.musiTide.peakRangeLabel || `sekitar ${weather.musiTide.peakHourLabel}`}</strong>
              </p>
              {weather.musiTide.rainOverlap && (
                <div className="p-2 rounded-lg bg-orange-100/90 border border-orange-300 text-[10px] font-semibold text-orange-950 flex items-start gap-1.5 leading-snug">
                  <AlertTriangle className="w-3.5 h-3.5 text-orange-700 shrink-0 mt-0.5" />
                  <span>{weather.musiTide.overlapMessage}</span>
                </div>
              )}
              <p className="text-[9px] text-slate-500 leading-snug">
                {weather.musiTide.sourceNote}
              </p>
            </div>
          )}

          {primaryAlert ? (
            <div
              className={`rounded-xl overflow-hidden text-[11px] border ${
                affectsPalembang
                  ? 'bg-red-50 border-red-200 text-red-900'
                  : 'bg-amber-50/70 border-amber-200 text-amber-950'
              }`}
            >
              <button
                type="button"
                onClick={() => setBmkgExpanded((prev) => !prev)}
                className={`w-full text-left p-2.5 transition flex items-start justify-between gap-2 ${
                  affectsPalembang ? 'hover:bg-red-100/50' : 'hover:bg-amber-100/40'
                }`}
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className={`font-bold ${affectsPalembang ? 'text-red-800' : 'text-amber-900'}`}>
                      Peringatan Dini BMKG
                    </span>
                    <span
                      className={`text-[9px] font-bold px-1.5 py-0.5 rounded-full ${
                        affectsPalembang
                          ? 'bg-red-600 text-white'
                          : 'bg-amber-200/90 text-amber-900'
                      }`}
                    >
                      {regionLabel}
                    </span>
                  </div>
                  <p
                    className={`mt-1 leading-snug ${
                      affectsPalembang ? 'text-red-800' : 'text-amber-900'
                    } ${bmkgExpanded ? '' : 'line-clamp-2'}`}
                  >
                    {primaryAlert.title}
                  </p>
                  <span
                    className={`inline-block mt-1 text-[10px] font-semibold underline ${
                      affectsPalembang ? 'text-red-700' : 'text-amber-800'
                    }`}
                  >
                    {bmkgExpanded
                      ? 'Sembunyikan detail'
                      : `Lihat detail lengkap${bmkgAlerts.length > 1 ? ` (${bmkgAlerts.length})` : ''}`}
                  </span>
                </div>
                <span className={`p-0.5 shrink-0 mt-0.5 ${affectsPalembang ? 'text-red-600' : 'text-amber-700'}`}>
                  {bmkgExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                </span>
              </button>

              {bmkgExpanded && (
                <div className="px-2.5 pb-2.5 pt-2 border-t border-slate-200/80 space-y-2.5 bg-white/80">
                  {bmkgAlerts.map((alert, idx) => (
                    <div key={`${alert.link || alert.title}-${idx}`} className={idx > 0 ? 'pt-2 border-t border-slate-100' : ''}>
                      {bmkgAlerts.length > 1 && (
                        <p className="font-bold text-slate-900 mb-0.5">{alert.title}</p>
                      )}
                      {(alert.pubDate || alert.expires) && (
                        <div className="text-[10px] text-slate-500 space-y-0.5 mb-1">
                          {alert.pubDate && (
                            <p className="flex items-center gap-1">
                              <Clock className="w-3 h-3 shrink-0" />
                              <span>Rilis: {formatBmkgTime(alert.pubDate)}</span>
                            </p>
                          )}
                          {alert.expires && (
                            <p className="text-slate-600 font-medium">
                              Berlaku s/d: {formatBmkgTime(alert.expires)}
                            </p>
                          )}
                        </div>
                      )}
                      {alert.areaDesc && (
                        <p className="text-[10px] text-slate-600 mb-1">
                          <strong>Wilayah:</strong> {alert.areaDesc}
                        </p>
                      )}
                      <p className="text-[11px] text-slate-700 leading-relaxed whitespace-pre-line">
                        {alert.description || 'Tidak ada rincian tambahan dari BMKG.'}
                      </p>
                      <a
                        href={alert.link || weather.bmkgSourceUrl || 'https://www.bmkg.go.id/alerts/nowcast/id'}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 mt-1.5 text-[10px] font-bold text-blue-700 hover:text-blue-900 underline"
                      >
                        <span>Sumber: BMKG (Buka Peringatan Resmi)</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    </div>
                  ))}
                  {weather.bmkgFetchedAt && (
                    <p className="text-[10px] text-slate-500 pt-1 border-t border-slate-100">
                      Sinkron BMKG terakhir: {formatBmkgTime(weather.bmkgFetchedAt)}
                      {weather.bmkgIsStale ? ' (data agak lama)' : ''}
                    </p>
                  )}
                </div>
              )}
            </div>
          ) : weather.bmkgStatus === 'stale' ? (
            <div className="bg-amber-50 border border-amber-200 rounded-xl p-2 text-[10px] text-amber-900 space-y-1">
              <p className="font-semibold">Data BMKG belum diperbarui</p>
              <p className="text-amber-800">
                {weather.bmkgFetchedAt
                  ? `Sinkron terakhir: ${formatBmkgTime(weather.bmkgFetchedAt)}. `
                  : 'Sinkronisasi tertunda. '}
                <a
                  href={weather.bmkgSourceUrl || 'https://www.bmkg.go.id/alerts/nowcast/id'}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline font-semibold text-blue-700"
                >
                  Cek langsung di BMKG
                </a>
              </p>
            </div>
          ) : weather.bmkgStatus === 'error' ? (
            <div className="bg-slate-100 border border-slate-200 rounded-xl p-2 text-[10px] text-slate-600 space-y-1">
              <p>
                Peringatan BMKG gagal dimuat. Cek{' '}
                <a
                  href={weather.bmkgSourceUrl || 'https://www.bmkg.go.id/alerts/nowcast/id'}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline font-semibold text-blue-700"
                >
                  situs resmi BMKG
                </a>.
              </p>
            </div>
          ) : weather.bmkgStatus === 'empty' ? (
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-2 text-[10px] text-slate-600 space-y-1">
              <p>Tidak ada peringatan aktif untuk Sumsel saat dicek.</p>
              <p className="text-slate-500">
                {weather.bmkgFetchedAt ? `Cek terakhir: ${formatBmkgTime(weather.bmkgFetchedAt)} • ` : ''}
                <a
                  href={weather.bmkgSourceUrl || 'https://www.bmkg.go.id/alerts/nowcast/id'}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline font-semibold text-blue-700"
                >
                  Sumber BMKG
                </a>
              </p>
            </div>
          ) : null}

          {isStale && (
            <p className="text-[10px] text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-2 py-1">
              Data cuaca terakhir {ageMin} menit lalu. Mungkin tidak sesuai kondisi sekarang.
            </p>
          )}
          <p className="text-[10px] text-slate-400 text-right">
            {isLive && ageMin !== null ? `Prakiraan • Open-Meteo • ${ageMin === 0 ? 'baru saja' : `${ageMin} menit lalu`}` : weather.updatedAt}
          </p>
        </div>
      )}
    </section>
  );
}
