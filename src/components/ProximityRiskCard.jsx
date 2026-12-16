import React from 'react';
import {
  X,
  Navigation,
  AlertTriangle,
  CheckCircle2,
  Share2,
  Crosshair,
  Phone,
  ExternalLink,
  Car,
  HeartPulse,
  MessageCircle
} from 'lucide-react';
import {
  HISTORICAL_HOTSPOTS,
  HEALTH_AND_EVAC_FACILITIES,
  EMERGENCY_CONTACTS,
  SAFETY_NOTICE,
  evaluateHotspotRisk,
  haversineKm,
  formatDistanceId,
  checkPointInRiskZones,
  getHotspotPassability,
  getGoogleMapsUrl,
  getGoogleMapsDirectionsUrl,
  buildWhatsAppShareUrl
} from '../lib/geo';

export default function ProximityRiskCard({
  userLocation,
  reports,
  riskLayers,
  isSimMode,
  simDuration,
  simIntensity,
  musiHighTide,
  nilaiHujan,
  weatherAgeMinutes,
  onPickTestLocation,
  onFlyTo,
  onClose,
  onToast
}) {
  if (!userLocation) return null;

  const { lat, lng, isSimulated, label } = userLocation;
  const inRiskZone = checkPointInRiskZones(lat, lng, riskLayers);

  // Hitung 3 titik historis terdekat
  const nearestHotspots = HISTORICAL_HOTSPOTS.map((hs) => {
    const distKm = haversineKm(lat, lng, hs.lat, hs.lng);
    const currentEval = isSimMode
      ? evaluateHotspotRisk(hs, simDuration, simIntensity, musiHighTide)
      : evaluateHotspotRisk(hs, null, null, false, weatherAgeMinutes, nilaiHujan);
    const passability = getHotspotPassability(hs.estDepthCm, currentEval.level);
    return { ...hs, distKm, currentEval, passability };
  })
    .sort((a, b) => a.distKm - b.distKm)
    .slice(0, 3);

  // Hitung Faskes / Posko Evakuasi terdekat
  const nearestFacility = HEALTH_AND_EVAC_FACILITIES.map((fac) => ({
    ...fac,
    distKm: haversineKm(lat, lng, fac.lat, fac.lng)
  })).sort((a, b) => a.distKm - b.distKm)[0];

  // Hitung laporan warga aktif dalam radius 3 km
  const nearbyReports = reports
    .filter((r) => r.status === 'active')
    .map((r) => ({ ...r, distKm: haversineKm(lat, lng, r.latitude, r.longitude) }))
    .filter((r) => r.distKm <= 3)
    .sort((a, b) => a.distKm - b.distKm);

  const closest = nearestHotspots[0];

  const buildShareMessage = () => {
    const shareUrl = isSimMode
      ? 'https://pantau-banjir-palembang.pages.dev/?mode=simulasi'
      : 'https://pantau-banjir-palembang.pages.dev';
    const lines = [
      `*Pantau Banjir Palembang${isSimMode ? ' [MODE SIMULASI]' : ''} — Cek Risiko ${label ? label : 'Sekitar Lokasi'}*`,
      `Koordinat: ${lat.toFixed(4)}, ${lng.toFixed(4)}`,
      inRiskZone
        ? 'Status Zona: Berada di dalam zona rawan historis (ilustratif).'
        : 'Status Zona: Di luar poligon zona rawan utama.',
      closest
        ? `Titik rawan terdekat: ${formatDistanceId(closest.distKm)} (${closest.name}) — status ${closest.currentEval.label} (${closest.passability.shortLabel}).`
        : '',
      nearbyReports.length > 0
        ? `Laporan warga aktif terdekat: ${formatDistanceId(nearbyReports[0].distKm)} (${nearbyReports[0].location_name}, tinggi air ${nearbyReports[0].water_depth_cm} cm).`
        : 'Laporan warga aktif dalam radius 3 km: Belum ada laporan (bukan jaminan bebas banjir).',
      nearestFacility
        ? `Faskes/Posko terdekat: ${nearestFacility.name} (${formatDistanceId(nearestFacility.distKm)}).`
        : '',
      `Cek peta: ${shareUrl}`
    ].filter(Boolean);
    return lines.join('\n');
  };

  const handleCopySummary = async () => {
    try {
      await navigator.clipboard.writeText(buildShareMessage());
      onToast('Ringkasan risiko disalin ke clipboard!', 'success');
    } catch {
      onToast('Gagal menyalin otomatis.', 'warning');
    }
  };

  const whatsappUrl = buildWhatsAppShareUrl(buildShareMessage());

  return (
    <section className="fixed bottom-16 left-2 right-2 sm:left-auto sm:bottom-20 sm:right-3 z-30 sm:w-[372px] max-h-[68vh] sm:max-h-[calc(100vh-140px)] bg-white/98 backdrop-blur-md border border-blue-200 shadow-2xl rounded-2xl overflow-hidden flex flex-col">
      <div className={`px-4 py-3 text-white flex items-center justify-between shrink-0 ${isSimMode ? 'bg-gradient-to-r from-amber-600 to-orange-600' : 'bg-gradient-to-r from-blue-600 to-cyan-600'}`}>
        <div className="flex items-center gap-2 min-w-0">
          <Navigation className="w-4 h-4 shrink-0" />
          <div className="min-w-0">
            <h3 className="text-xs font-bold truncate">
              {isSimMode ? '[Simulasi] ' : ''}
              {label ? `Radar Tujuan: ${label}` : `Radar Sekitar Anda ${isSimulated ? '(Titik Peta)' : '(GPS)'}`}
            </h3>
            <p className="text-[10px] text-white/90 font-mono">
              {lat.toFixed(4)}, {lng.toFixed(4)} • Radius 2 km
            </p>
          </div>
        </div>
        <button type="button" onClick={onClose} aria-label="Tutup kartu radar" className="p-1 rounded-lg hover:bg-white/20 shrink-0">
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="p-3.5 overflow-y-auto custom-scrollbar space-y-3 text-xs">
        <div
          className={`px-3 py-2 rounded-xl border font-semibold flex items-center gap-2 ${
            inRiskZone
              ? 'bg-amber-50 border-amber-200 text-amber-800'
              : 'bg-slate-50 border-slate-200 text-slate-700'
          }`}
        >
          {inRiskZone ? (
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
          ) : (
            <CheckCircle2 className="w-4 h-4 text-slate-500 shrink-0" />
          )}
          <span>
            {inRiskZone
              ? 'Titik ini berada di dalam poligon zona rawan historis.'
              : 'Titik ini di luar poligon zona rawan utama (tetap waspada).'}
          </span>
        </div>

        {closest && (
          <div className="bg-slate-900 text-white rounded-xl p-3 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[10px] uppercase tracking-wider text-cyan-300 font-bold">
                {isSimMode ? 'Skenario Simulasi Terdekat' : 'Titik Rawan Terdekat'}
              </p>
              <span className={`text-[9px] font-bold px-2 py-0.5 rounded-full border ${closest.passability.badgeClass}`}>
                {closest.passability.shortLabel}
              </span>
            </div>
            <p className="text-xs leading-relaxed">
              <strong>{formatDistanceId(closest.distKm)}</strong> dari titik ini ({closest.name}) — status{' '}
              <strong className="text-amber-300">{closest.currentEval.label}</strong>{closest.estDepthCm ? ` (kedalaman yang pernah diberitakan: ${closest.estDepthCm})` : ''}.
            </p>
          </div>
        )}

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

        <div className="space-y-1.5">
          <p className="text-[11px] font-bold text-slate-600">3 Titik Rawan Historis Terdekat:</p>
          {nearestHotspots.map((hs) => (
            <div
              key={hs.id}
              className="p-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 transition space-y-1.5"
            >
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => onFlyTo(hs.lat, hs.lng)}
                  className="font-bold text-slate-900 truncate text-left hover:text-blue-600"
                >
                  {hs.name}
                </button>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-100 text-blue-800 shrink-0">
                  {formatDistanceId(hs.distKm)}
                </span>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-1 text-[10px] text-slate-500">
                <span className={`px-1.5 py-0.5 rounded font-bold ${hs.currentEval.bgClass}`}>
                  {hs.currentEval.label}
                </span>
                <div className="flex items-center gap-1">
                  <span className={`px-1.5 py-0.5 rounded border font-semibold flex items-center gap-0.5 ${hs.passability.badgeClass}`}>
                    <Car className="w-2.5 h-2.5" />
                    {hs.passability.shortLabel}
                  </span>
                  <a
                    href={getGoogleMapsUrl(hs.lat, hs.lng)}
                    target="_blank"
                    rel="noopener noreferrer"
                    title="Buka di Google Maps"
                    className="px-1.5 py-0.5 rounded bg-slate-100 hover:bg-blue-100 text-blue-700 font-semibold inline-flex items-center gap-0.5"
                  >
                    Maps
                    <ExternalLink className="w-2.5 h-2.5" />
                  </a>
                </div>
              </div>
            </div>
          ))}
        </div>

        <p className="text-[10px] text-slate-500 bg-slate-50 border border-slate-200 rounded-xl p-2 leading-relaxed">
          {SAFETY_NOTICE}
        </p>

        {nearestFacility && (
          <div className="bg-emerald-50/80 border border-emerald-200 rounded-xl p-2.5 space-y-2">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-start gap-2 min-w-0">
                <HeartPulse className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <p className="text-[10px] font-bold uppercase text-emerald-700">
                    Faskes / Posko Terdekat ({formatDistanceId(nearestFacility.distKm)})
                  </p>
                  <p className="text-xs font-bold text-slate-900 truncate">{nearestFacility.name}</p>
                  <p className="text-[10px] text-slate-600 truncate">{nearestFacility.info}</p>
                </div>
              </div>
              <a
                href={getGoogleMapsDirectionsUrl(lat, lng, nearestFacility.lat, nearestFacility.lng, nearestFacility.name)}
                target="_blank"
                rel="noopener noreferrer"
                className="px-2 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-bold shrink-0 inline-flex items-center gap-1"
              >
                Rute
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>

            <div className="pt-1.5 border-t border-emerald-200/80">
              <p className="text-[10px] font-bold text-slate-600 mb-1.5">Panggilan Darurat Cepat Palembang:</p>
              <div className="grid grid-cols-3 gap-1.5">
                {EMERGENCY_CONTACTS.map((c) => (
                  <a
                    key={c.phone}
                    href={`tel:${c.phone}`}
                    className={`flex items-center justify-center gap-1 py-1.5 px-2 rounded-lg text-[10px] font-bold transition ${c.colorClass}`}
                  >
                    <Phone className="w-3 h-3 shrink-0" />
                    <span className="truncate">{c.label}</span>
                  </a>
                ))}
              </div>
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-1.5 pt-2 border-t border-slate-100">
          <button
            type="button"
            onClick={onPickTestLocation}
            className="flex items-center gap-1 px-2.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-semibold"
          >
            <Crosshair className="w-3.5 h-3.5" />
            Ubah Titik
          </button>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleCopySummary}
              className="flex items-center gap-1 px-2.5 py-2 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 text-[11px] font-bold"
            >
              <Share2 className="w-3.5 h-3.5" />
              Salin
            </button>
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-1 px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              WhatsApp
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}
