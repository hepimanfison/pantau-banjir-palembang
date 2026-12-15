import React from 'react';
import { X, Navigation, AlertTriangle, CheckCircle2, Share2, Crosshair } from 'lucide-react';
import {
  HISTORICAL_HOTSPOTS,
  evaluateHotspotRisk,
  haversineKm,
  formatDistanceId,
  checkPointInRiskZones
} from '../lib/geo';

export default function ProximityRiskCard({
  userLocation,
  reports,
  riskLayers,
  simDuration,
  simIntensity,
  musiHighTide,
  onPickTestLocation,
  onFlyTo,
  onClose,
  onToast
}) {
  if (!userLocation) return null;

  const { lat, lng, isSimulated } = userLocation;
  const inRiskZone = checkPointInRiskZones(lat, lng, riskLayers);

  // Hitung 3 titik historis terdekat
  const nearestHotspots = HISTORICAL_HOTSPOTS.map((hs) => {
    const distKm = haversineKm(lat, lng, hs.lat, hs.lng);
    const currentEval = evaluateHotspotRisk(hs, simDuration, simIntensity, musiHighTide);
    const heavy1hEval = evaluateHotspotRisk(hs, 1, 35, musiHighTide); // Skenario hujan lebat 1 jam (35 mm)
    return { ...hs, distKm, currentEval, heavy1hEval };
  })
    .sort((a, b) => a.distKm - b.distKm)
    .slice(0, 3);

  // Hitung laporan warga aktif dalam radius 3 km
  const nearbyReports = reports
    .filter((r) => r.status === 'active')
    .map((r) => ({ ...r, distKm: haversineKm(lat, lng, r.latitude, r.longitude) }))
    .filter((r) => r.distKm <= 3)
    .sort((a, b) => a.distKm - b.distKm);

  const closest = nearestHotspots[0];

  const handleShareSummary = async () => {
    const lines = [
      `Pantau Banjir Palembang — Cek Risiko Sekitar Lokasi (${lat.toFixed(4)}, ${lng.toFixed(4)})`,
      inRiskZone ? 'Status Zona: Berada di dalam Zona Rawan Banjir Historis.' : 'Status Zona: Di luar poligon zona rawan utama.',
      closest
        ? `Titik rawan terdekat: ${formatDistanceId(closest.distKm)} (${closest.name}) — potensi genangan ${closest.estDepthCm} jika hujan lebat 1 jam.`
        : '',
      nearbyReports.length > 0
        ? `Laporan warga aktif terdekat: ${formatDistanceId(nearbyReports[0].distKm)} (${nearbyReports[0].location_name}, tinggi air ${nearbyReports[0].water_depth_cm} cm).`
        : 'Laporan warga aktif dalam radius 3 km: Nihil.',
      'Sumber: https://pantau-banjir-palembang.pages.dev'
    ].filter(Boolean);

    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      onToast('Ringkasan risiko sekitar Anda disalin (siap tempel ke WhatsApp)!', 'success');
    } catch {
      onToast('Gagal menyalin otomatis.', 'warning');
    }
  };

  return (
    <section className="fixed bottom-20 right-3 z-30 w-[360px] max-w-[calc(100vw-24px)] max-h-[calc(100vh-140px)] bg-white/98 backdrop-blur-md border border-blue-200 shadow-2xl rounded-2xl overflow-hidden flex flex-col">
      <div className="px-4 py-3 bg-gradient-to-r from-blue-600 to-cyan-600 text-white flex items-center justify-between">
        <div className="flex items-center gap-2 min-w-0">
          <Navigation className="w-4 h-4 shrink-0" />
          <div className="min-w-0">
            <h3 className="text-xs font-bold truncate">
              Radar Risiko Sekitar Anda {isSimulated ? '(Simulasi Peta)' : '(GPS)'}
            </h3>
            <p className="text-[10px] text-blue-100 font-mono">
              {lat.toFixed(4)}, {lng.toFixed(4)} • Radius 2 km
            </p>
          </div>
        </div>
        <button type="button" onClick={onClose} className="p-1 rounded-lg hover:bg-white/20">
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="p-3.5 overflow-y-auto custom-scrollbar space-y-3 text-xs">
        {/* Status Zona */}
        <div
          className={`px-3 py-2 rounded-xl border font-semibold flex items-center gap-2 ${
            inRiskZone
              ? 'bg-amber-50 border-amber-200 text-amber-800'
              : 'bg-emerald-50 border-emerald-200 text-emerald-800'
          }`}
        >
          {inRiskZone ? (
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
          ) : (
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          )}
          <span>
            {inRiskZone
              ? 'Posisi Anda berada di dalam Zona Rawan Banjir Historis.'
              : 'Posisi Anda di luar poligon zona rawan historis utama.'}
          </span>
        </div>

        {/* Highlight Titik Terdekat */}
        {closest && (
          <div className="bg-slate-900 text-white rounded-xl p-3 space-y-1">
            <p className="text-[10px] uppercase tracking-wider text-cyan-300 font-bold">
              Potensi Genangan Terdekat
            </p>
            <p className="text-xs leading-relaxed">
              <strong>{formatDistanceId(closest.distKm)}</strong> dari lokasi Anda ({closest.name}) berpotensi tergenang{' '}
              <strong className="text-amber-300">{closest.estDepthCm}</strong> jika terjadi hujan lebat 1 jam.
            </p>
          </div>
        )}

        {/* Laporan Warga Aktif Terdekat */}
        {nearbyReports.length > 0 && (
          <div className="bg-red-50 border border-red-200 rounded-xl p-2.5">
            <p className="text-[11px] font-bold text-red-800">
              {nearbyReports.length} Laporan Banjir Aktif dalam 3 km:
            </p>
            <p className="text-[11px] text-red-700 mt-0.5">
              Terdekat: <strong>{formatDistanceId(nearbyReports[0].distKm)}</strong> — {nearbyReports[0].location_name} ({nearbyReports[0].water_depth_cm} cm)
            </p>
          </div>
        )}

        {/* Daftar 3 Titik Historis Terdekat */}
        <div className="space-y-1.5">
          <p className="text-[11px] font-bold text-slate-600">3 Titik Rawan Historis Terdekat:</p>
          {nearestHotspots.map((hs) => (
            <button
              key={hs.id}
              type="button"
              onClick={() => onFlyTo(hs.lat, hs.lng)}
              className="w-full text-left p-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 transition"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-slate-900 truncate">{hs.name}</span>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-100 text-blue-800 shrink-0">
                  {formatDistanceId(hs.distKm)}
                </span>
              </div>
              <div className="flex items-center justify-between mt-1 text-[10px] text-slate-500">
                <span>Potensi hujan lebat: <strong className="text-slate-700">{hs.estDepthCm}</strong></span>
                <span className={`px-1.5 py-0.5 rounded font-bold ${hs.currentEval.bgClass}`}>
                  {hs.currentEval.label}
                </span>
              </div>
            </button>
          ))}
        </div>

        {/* Actions */}
        <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100">
          <button
            type="button"
            onClick={onPickTestLocation}
            className="flex items-center gap-1.5 px-2.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-semibold"
          >
            <Crosshair className="w-3.5 h-3.5" />
            Ubah Titik di Peta
          </button>
          <button
            type="button"
            onClick={handleShareSummary}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-bold"
          >
            <Share2 className="w-3.5 h-3.5" />
            Salin Info
          </button>
        </div>
      </div>
    </section>
  );
}
