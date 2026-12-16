import React, { useState } from 'react';
import {
  WifiOff, RefreshCw, Map as MapIcon, PlusCircle, CloudRain, AlertTriangle,
  Car, Phone, ExternalLink, Clock, Trash2, Send, ShieldCheck, MapPin, Waves
} from 'lucide-react';
import {
  getSeverityMeta,
  HEALTH_AND_EVAC_FACILITIES,
  EMERGENCY_CONTACTS,
  getGoogleMapsUrl,
  getGoogleMapsDirectionsUrl,
  HOTSPOT_THRESHOLD_META,
  teksSumber,
  SAFETY_NOTICE
} from '../lib/geo';
import { formatCacheTimestamp } from '../lib/offlineCache';
import { classifyBmkgAlertRegion } from '../lib/bmkgRegion';

export default function LiteModeView({
  headerBottom,
  isOnline,
  usingCachedReports,
  reportsCacheTime,
  usingCachedWeather,
  weatherCacheTime,
  weather,
  weatherAlert,
  reports,
  filteredReports,
  activeFilter,
  onChangeFilter,
  offlineQueue,
  isSyncingQueue,
  onSyncQueue,
  onRemoveQueued,
  hotspotEvaluations,
  onRefresh,
  onOpenReportModal,
  onExitLiteMode,
  onSelectReport
}) {
  const [tab, setTab] = useState('reports'); // 'reports' | 'hotspots' | 'facilities'

  const nowMs = Date.now();
  const bmkgAlerts = (weather?.bmkgAlerts || []).filter((a) => {
    if (!a.expires) return true;
    const exp = Date.parse(a.expires);
    return !Number.isFinite(exp) || exp > nowMs;
  });
  const primaryBmkg = bmkgAlerts[0];
  const bmkgRegion = classifyBmkgAlertRegion(bmkgAlerts);
  const affectsPalembang = bmkgRegion.affectsPalembang;

  return (
    <main
      style={{ paddingTop: `${headerBottom + 6}px` }}
      className="min-h-screen h-screen overflow-y-auto bg-slate-100 pb-24 px-3 sm:px-6"
    >
      <div className="max-w-3xl mx-auto space-y-3">
        {/* Banner Mode Hemat Data & Status Koneksi */}
        <div className="bg-white border border-slate-200 rounded-2xl p-3.5 shadow-sm space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold ${
                isOnline ? 'bg-emerald-50 text-emerald-800 border border-emerald-200' : 'bg-amber-100 text-amber-900 border border-amber-300'
              }`}>
                <WifiOff className="w-3.5 h-3.5" />
                {isOnline ? 'Mode Hemat Data (Tanpa Peta)' : 'Sedang Offline'}
              </span>
              <span className="text-[11px] text-slate-500">
                Tile peta tidak dimuat untuk menghemat kuota &amp; sinyal lemah.
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={onRefresh}
                disabled={!isOnline}
                className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center gap-1 px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 disabled:opacity-50 text-slate-700 text-xs font-semibold transition"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Muat Ulang
              </button>
              <button
                type="button"
                onClick={onExitLiteMode}
                className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition"
              >
                <MapIcon className="w-3.5 h-3.5" />
                Buka Peta
              </button>
            </div>
          </div>

          {(!isOnline || usingCachedReports || usingCachedWeather) && (
            <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-950 text-xs flex items-start gap-2">
              <Clock className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
              <div>
                <p className="font-bold">
                  {!isOnline
                    ? 'Tidak ada koneksi internet — menampilkan data tersimpan terakhir.'
                    : 'Sebagian data ditampilkan dari penyimpanan lokal (cache).'}
                </p>
                <p className="text-[11px] text-amber-800 mt-0.5">
                  Laporan terakhir disimpan: <strong>{formatCacheTimestamp(reportsCacheTime)}</strong>
                  {weatherCacheTime ? ` • Cuaca disimpan: ${formatCacheTimestamp(weatherCacheTime)}` : ''}
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Ringkasan Cuaca Ringan */}
        <div className="bg-white border border-slate-200 rounded-2xl p-3.5 shadow-sm">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <CloudRain className="w-4 h-4 text-blue-600 shrink-0" />
              <div>
                <p className="text-xs font-bold text-slate-900">Prakiraan Cuaca Palembang</p>
                <p className="text-[11px] text-slate-500">
                  {weather.source === 'live'
                    ? `Prakiraan hari ini: ~${weather.todayMm} mm • ${weatherAlert.shortLabel}`
                    : 'Data cuaca tidak tersedia'}
                  {usingCachedWeather && weatherCacheTime ? ` (Cache: ${formatCacheTimestamp(weatherCacheTime)})` : ''}
                </p>
              </div>
            </div>
            <span className={`px-2.5 py-1 rounded-xl border text-[11px] font-bold ${weatherAlert.headerBox} ${weatherAlert.headerText}`}>
              {weatherAlert.shortLabel}
            </span>
          </div>
          {primaryBmkg ? (
            <div className={`mt-2.5 p-2.5 rounded-xl border text-xs space-y-1 ${
              affectsPalembang ? 'bg-red-50 border-red-200 text-red-900' : 'bg-amber-50 border-amber-200 text-amber-950'
            }`}>
              <div className="flex flex-wrap items-center gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                <span className="font-bold">Peringatan Dini BMKG</span>
                <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                  affectsPalembang ? 'bg-red-600 text-white' : 'bg-amber-200 text-amber-950'
                }`}>
                  {bmkgRegion.label}
                </span>
              </div>
              {primaryBmkg.title && <p className="text-[11px] font-semibold leading-snug">{primaryBmkg.title}</p>}
              {primaryBmkg.areaDesc && (
                <p className="text-[10px] opacity-90">
                  <strong>Wilayah:</strong> {primaryBmkg.areaDesc}
                </p>
              )}
              <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] pt-0.5">
                {primaryBmkg.expires && (
                  <span>
                    Berlaku s/d {new Date(primaryBmkg.expires).toLocaleTimeString('id-ID', { timeZone: 'Asia/Jakarta', hour: '2-digit', minute: '2-digit' })} WIB
                  </span>
                )}
                <a
                  href={primaryBmkg.link || weather.bmkgSourceUrl || 'https://www.bmkg.go.id/alerts/nowcast/id'}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-bold text-blue-700 underline"
                >
                  Sumber BMKG <ExternalLink className="w-3 h-3" />
                </a>
              </div>
            </div>
          ) : weather?.bmkgStatus === 'stale' ? (
            <div className="mt-2.5 p-2.5 rounded-xl border bg-amber-50 border-amber-200 text-amber-900 text-[11px]">
              <p className="font-bold">Data BMKG belum diperbarui</p>
              <a
                href={weather.bmkgSourceUrl || 'https://www.bmkg.go.id/alerts/nowcast/id'}
                target="_blank"
                rel="noopener noreferrer"
                className="underline font-semibold text-blue-700"
              >
                Cek langsung di BMKG
              </a>
            </div>
          ) : null}

          {weather?.musiTide && (
            <div className={`mt-2.5 p-2.5 rounded-xl border text-xs space-y-1 ${
              weather.musiTide.rainOverlap
                ? 'bg-orange-50 border-orange-300 text-orange-950'
                : 'bg-cyan-50/70 border-cyan-200 text-slate-800'
            }`}>
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-slate-900 flex items-center gap-1.5">
                  <Waves className="w-3.5 h-3.5 text-cyan-700 shrink-0" />
                  Pasang Sungai Musi
                </span>
                <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                  weather.musiTide.trend === 'Mendekati Puncak Pasang'
                    ? 'bg-orange-200 text-orange-950 border-orange-300'
                    : weather.musiTide.trend === 'Sedang Naik'
                      ? 'bg-cyan-100 text-cyan-900 border-cyan-300'
                      : 'bg-white text-slate-600 border-slate-200'
                }`}>
                  {weather.musiTide.trend}
                </span>
              </div>
              <p className="text-[11px] leading-snug">
                Estimasi puncak pasang: <strong>{weather.musiTide.peakRangeLabel || `sekitar ${weather.musiTide.peakHourLabel}`}</strong>
              </p>
              {weather.musiTide.rainOverlap && (
                <p className="text-[10px] font-semibold text-orange-900 leading-snug">
                  {weather.musiTide.overlapMessage}
                </p>
              )}
              <p className="text-[10px] text-slate-500 leading-snug">{weather.musiTide.sourceNote}</p>
            </div>
          )}
        </div>

        {/* Antrean Laporan Offline (Belum Terkirim) */}
        {offlineQueue.length > 0 && (
          <div className="bg-amber-50 border border-amber-300 rounded-2xl p-3.5 shadow-sm space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-xs font-bold text-amber-950">
                  Antrean Laporan Offline ({offlineQueue.length} belum terkirim)
                </h2>
                <p className="text-[11px] text-amber-800">
                  Akan otomatis dikirim ke server saat koneksi internet kembali normal.
                </p>
              </div>
              <button
                type="button"
                onClick={onSyncQueue}
                disabled={!isOnline || isSyncingQueue}
                className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white text-xs font-bold transition"
              >
                <Send className="w-3.5 h-3.5" />
                {isSyncingQueue ? 'Mengirim...' : 'Kirim Sekarang'}
              </button>
            </div>
            <div className="space-y-2">
              {offlineQueue.map((item) => (
                <div key={item.localId} className="bg-white border border-amber-200 rounded-xl p-2.5 flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-300">
                        Belum terkirim
                      </span>
                      <span className="text-xs font-bold text-slate-900 truncate">{item.location_name}</span>
                    </div>
                    <p className="text-[11px] text-slate-600 mt-1">{item.description || 'Tanpa catatan tambahan.'}</p>
                    <p className="text-[10px] text-slate-400 mt-0.5">
                      Disimpan lokal: {formatCacheTimestamp(item.queuedAt)} • Perkiraan {item.water_depth_cm} cm
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onRemoveQueued(item.localId)}
                    aria-label="Hapus dari antrean offline"
                    className="min-w-[44px] min-h-[44px] flex items-center justify-center p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 transition shrink-0"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Tab Navigasi Konten Ringan */}
        <div className="bg-white border border-slate-200 rounded-2xl p-2 shadow-sm grid grid-cols-3 gap-1.5">
          {[
            { id: 'reports', label: `Laporan (${reports.length})` },
            { id: 'hotspots', label: `Titik Rawan (${hotspotEvaluations.length})` },
            { id: 'facilities', label: 'Faskes & 112' }
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`min-h-[44px] py-2 px-2 rounded-xl text-xs font-bold transition ${
                tab === t.id ? 'bg-slate-900 text-white shadow-sm' : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Isi Tab: Laporan Warga */}
        {tab === 'reports' && (
          <div className="space-y-2.5">
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
              {[
                { id: 'all', label: 'Semua' },
                { id: 'high', label: 'Tinggi' },
                { id: 'medium', label: 'Sedang' },
                { id: 'low', label: 'Rendah' },
                { id: 'receded', label: 'Sudah Surut' }
              ].map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => onChangeFilter(f.id)}
                  className={`min-h-[44px] min-w-[44px] px-3 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition ${
                    activeFilter === f.id ? 'bg-slate-900 text-white' : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            {filteredReports.length === 0 ? (
              <div className="bg-white border border-slate-200 rounded-2xl p-6 text-center">
                <p className="text-xs font-bold text-slate-700">
                  Belum ada laporan pada filter ini. Ini tidak berarti tidak ada banjir.
                </p>
                <p className="text-[11px] text-slate-500 mt-1">{SAFETY_NOTICE}</p>
              </div>
            ) : (
              filteredReports.map((rep) => {
                const meta = getSeverityMeta(rep.severity, rep.status);
                return (
                  <div
                    key={rep.id}
                    className="bg-white border border-slate-200 rounded-2xl p-3.5 shadow-sm space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${meta.dotClass}`} />
                          <h3 className="text-xs sm:text-sm font-bold text-slate-900">{rep.location_name}</h3>
                          {rep.is_verified && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold">
                              <ShieldCheck className="w-3 h-3" /> Ditinjau
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-slate-400 mt-0.5">
                          {formatCacheTimestamp(rep.created_at)} • Masih banjir: {rep.still_flooded_count || 0} • Surut: {rep.receded_count || 0}
                        </p>
                      </div>
                      <span className={`text-[11px] font-bold px-2.5 py-1 rounded-full shrink-0 ${meta.badgeClass}`}>
                        {rep.water_depth_cm} cm
                      </span>
                    </div>
                    {rep.description && <p className="text-xs text-slate-700 leading-relaxed">{rep.description}</p>}
                    <div className="flex items-center justify-between pt-1.5 border-t border-slate-100 text-xs">
                      <button
                        type="button"
                        onClick={() => onSelectReport(rep.id, false)}
                        className="font-semibold text-blue-600 hover:underline"
                      >
                        Lihat detail &amp; validasi
                      </button>
                      <a
                        href={getGoogleMapsUrl(rep.latitude, rep.longitude)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-slate-600 hover:text-blue-600 font-medium"
                      >
                        Google Maps <ExternalLink className="w-3 h-3" />
                      </a>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}

        {/* Isi Tab: Titik Rawan */}
        {tab === 'hotspots' && (
          <div className="space-y-2">
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-2.5 text-[11px] text-slate-600">
              <strong>Sumber:</strong> {HOTSPOT_THRESHOLD_META.sumber_titik}. Koordinat jalan: © OpenStreetMap.
                  {hotspotEvaluations[0] && <span className="block mt-1"><strong>Status sekarang:</strong> {hotspotEvaluations[0].eval.keterangan}.</span>}
            </div>
            {hotspotEvaluations.map((hs) => (
              <div key={hs.id} className="bg-white border border-slate-200 rounded-2xl p-3.5 shadow-sm space-y-1.5">
                <div className="flex items-start justify-between gap-2">
                  <h3 className="text-xs sm:text-sm font-bold text-slate-900">{hs.name}</h3>
                  <span className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full shrink-0 ${hs.eval.bgClass}`}>
                    {hs.eval.label}
                  </span>
                </div>
                <p className="text-xs text-slate-600">{hs.cause}</p>
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-slate-100 text-[11px]">
                  <span className={`px-2 py-0.5 rounded-lg border font-semibold inline-flex items-center gap-1 ${hs.passability.badgeClass}`}>
                    <Car className="w-3 h-3" />
                    {hs.passability.shortLabel}
                  </span>
                  <span className="text-slate-500">{teksSumber(hs)}</span>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Isi Tab: Faskes & Kontak Darurat */}
        {tab === 'facilities' && (
          <div className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {EMERGENCY_CONTACTS.map((c) => (
                <a
                  key={c.phone}
                  href={`tel:${c.phone}`}
                  className={`flex items-center justify-center gap-2 py-3 px-3 rounded-2xl font-bold text-xs shadow-sm transition ${c.colorClass}`}
                >
                  <Phone className="w-4 h-4" />
                  <span>{c.label} ({c.sub})</span>
                </a>
              ))}
            </div>
            <div className="space-y-2">
              {HEALTH_AND_EVAC_FACILITIES.map((fac) => {
                const isPerm = fac.statusType !== 'temporary' && fac.type === 'hospital';
                return (
                  <div key={fac.id} className="bg-white border border-slate-200 rounded-2xl p-3.5 shadow-sm space-y-1.5">
                    <span className={`inline-block text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                      isPerm
                        ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                        : 'bg-amber-50 text-amber-900 border-amber-300'
                    }`}>
                      {isPerm ? 'FASKES PERMANEN' : 'POSKO SEMENTARA • CEK STATUS AKTIF'}
                    </span>
                    <h3 className="text-xs sm:text-sm font-bold text-slate-900">{fac.name}</h3>
                    <p className="text-xs text-slate-600 flex items-start gap-1.5">
                      <MapPin className="w-3.5 h-3.5 shrink-0 mt-0.5 text-slate-400" />
                      {fac.address}
                    </p>
                    <p className="text-[11px] text-slate-500">{fac.info}</p>
                    <a
                      href={getGoogleMapsDirectionsUrl(null, null, fac.lat, fac.lng, fac.name)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-bold text-blue-600 hover:underline pt-1"
                    >
                      Buka Rute di Google Maps <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Tombol Lapor Banjir mengambang */}
      <div className="fixed bottom-4 right-4 z-30">
        <button
          type="button"
          onClick={onOpenReportModal}
          className="min-h-[44px] min-w-[44px] flex items-center gap-2 px-4 py-3 rounded-2xl bg-blue-600 hover:bg-blue-700 text-white text-xs sm:text-sm font-bold shadow-xl transition"
        >
          <PlusCircle className="w-4 h-4" />
          Lapor Banjir {!isOnline ? '(Antrean Offline)' : ''}
        </button>
      </div>
    </main>
  );
}
