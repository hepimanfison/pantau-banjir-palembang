import React, { useState } from 'react';
import TurnstileWidget from './TurnstileWidget';
import {
  X,
  BadgeCheck,
  AlertTriangle,
  Droplets,
  Sun,
  Car,
  ExternalLink,
  MessageCircle, Flag
} from 'lucide-react';
import {
  SAFETY_NOTICE,
  formatDistanceId,
  titikRawanTerdekat,
  getSeverityMeta,
  getReportTrustLabel,
  getVehiclePassability,
  getGoogleMapsUrl,
  buildWhatsAppShareUrl
} from '../lib/geo';

export default function ReportDetailCard({ report, allReports = [], currentRainMm, userVote, onClose, onVote, onFlag }) {
  if (!report) return null;
  const [turnstileToken, setTurnstileToken] = useState('');
  const [tsResetKey, setTsResetKey] = useState(0);
  const meta = getSeverityMeta(report.severity, report.status);
  const trust = getReportTrustLabel(report, allReports);
  const passability = getVehiclePassability(report.water_depth_cm, report.status);
  const titikDekat = titikRawanTerdekat(report.latitude, report.longitude);
  const mapsUrl = getGoogleMapsUrl(report.latitude, report.longitude);

  const waText = [
    `*Laporan Banjir Palembang — ${report.location_name}*`,
    `Status: ${report.status === 'receded' ? 'Sudah Surut' : `Keparahan ${meta.label}`}`,
    `Estimasi Tinggi Air: ${report.water_depth_cm} cm`,
    `Saran Akses: ${passability.label}`,
    report.description ? `Catatan: ${report.description}` : '',
    `Lokasi Maps: ${mapsUrl}`,
    'Pantau live: https://pantau-banjir-palembang.pages.dev'
  ].filter(Boolean).join('\n');

  return (
    <section className="fixed bottom-16 left-2 right-2 sm:left-auto sm:bottom-20 sm:right-3 z-30 sm:w-[360px] max-h-[70vh] sm:max-h-[calc(100vh-120px)] bg-white/98 backdrop-blur-md border border-slate-200 shadow-2xl rounded-2xl overflow-hidden flex flex-col">
      <div className="relative h-36 sm:h-40 bg-gradient-to-br from-slate-700 to-slate-900 shrink-0">
        {report.photo_url && report.is_verified ? (
          <img src={report.photo_url} alt={report.location_name} className="w-full h-full object-cover" />
        ) : (
          <div className="w-full h-full flex items-center justify-center text-slate-400 text-xs">
            Belum ada foto lapangan
          </div>
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-slate-900/80 via-transparent to-slate-900/20" />
        <button
          type="button"
          onClick={onClose}
          aria-label="Tutup detail laporan"
          className="absolute top-3 right-3 w-8 h-8 rounded-full bg-slate-900/60 hover:bg-slate-900/80 text-white flex items-center justify-center transition"
        >
          <X className="w-4 h-4" />
        </button>
        <div className="absolute top-3 left-3 flex flex-wrap gap-1.5">
          <span className={`px-2.5 py-1 rounded-full text-[11px] font-bold shadow-sm ${meta.badgeClass}`}>
            {report.status === 'receded' ? 'Sudah Surut' : `Keparahan: ${meta.label}`}
          </span>
          <span className={`px-2.5 py-1 rounded-full text-[11px] font-bold shadow-sm flex items-center gap-1 ${trust.badgeClass}`}>
            <BadgeCheck className="w-3.5 h-3.5" />
            {trust.label}
          </span>
        </div>
        <div className="absolute bottom-3 left-3 right-3 text-white">
          <h3 className="text-sm font-bold leading-snug">{report.location_name}</h3>
          <p className="text-[11px] text-slate-200 mt-0.5">
            {new Date(report.created_at).toLocaleString('id-ID', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}
            {' • '}
            {Number(report.latitude).toFixed(4)}, {Number(report.longitude).toFixed(4)}
          </p>
        </div>
      </div>

      <div className="p-4 overflow-y-auto custom-scrollbar space-y-3">
        <div className={`px-3 py-2 rounded-xl border text-xs font-bold flex items-center gap-2 ${passability.badgeClass}`}>
          <Car className="w-4 h-4 shrink-0" />
          <span>{passability.label}</span>
        </div>

        {titikDekat?.dekat && (
          <div className="px-3 py-2 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs font-semibold flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
            <span>Dekat titik rawan: {titikDekat.name} ({formatDistanceId(titikDekat.km)})</span>
          </div>
        )}

        <div className="grid grid-cols-2 gap-2.5">
          <div className="bg-slate-50 border border-slate-100 rounded-xl p-2.5">
            <span className="text-[11px] text-slate-500 block">Estimasi Tinggi Air</span>
            <span className="text-base font-extrabold text-slate-900">{report.water_depth_cm > 0 ? `${report.water_depth_cm} cm` : 'Tidak tahu'}</span>
          </div>
          <div className="bg-slate-50 border border-slate-100 rounded-xl p-2.5">
            <span className="text-[11px] text-slate-500 block">Prakiraan Hujan</span>
            <span className="text-base font-extrabold text-blue-600">
              {currentRainMm !== null && currentRainMm !== undefined ? `${currentRainMm} mm` : 'N/A'}
            </span>
          </div>
        </div>

        <div>
          <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Kondisi Akses Jalan</span>
          <p className="text-xs text-slate-700 leading-relaxed mt-1">{report.description || 'Tidak ada keterangan tambahan.'}</p>
        </div>

        <p className="text-[10px] text-slate-500 bg-slate-50 border border-slate-200 rounded-xl p-2 leading-relaxed">
          {SAFETY_NOTICE}
        </p>

        <div className="grid grid-cols-2 gap-2">
          <a
            href={mapsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold transition"
          >
            <ExternalLink className="w-3.5 h-3.5 text-blue-600" />
            <span>Buka di Maps</span>
          </a>
          <a
            href={buildWhatsAppShareUrl(waText)}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition"
          >
            <MessageCircle className="w-3.5 h-3.5" />
            <span>Share WA</span>
          </a>
        </div>

        <div className="pt-2 border-t border-slate-100 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-800">Validasi Kondisi Warga</span>
            <span className={`text-[11px] ${userVote ? 'font-semibold text-blue-600' : 'text-slate-500'}`}>
              {userVote ? (userVote === 'still' ? 'Pilihan Anda: Masih Banjir (klik untuk ubah)' : 'Pilihan Anda: Sudah Surut (klik untuk ubah)') : '1 suara / perangkat'}
            </span>
          </div>
          <TurnstileWidget resetKey={tsResetKey} onToken={setTurnstileToken} />
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
                            onClick={async () => { await onVote('still', turnstileToken); setTsResetKey((k) => k + 1); }}
              className="flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 text-xs font-bold transition disabled:opacity-50"
            >
              <Droplets className="w-4 h-4" />
              <span>Masih Banjir</span>
              <span className="px-1.5 py-0.5 rounded-full bg-red-200/80 text-[11px]">{report.still_flooded_count}</span>
            </button>
            <button
              type="button"
                            onClick={async () => { await onVote('receded', turnstileToken); setTsResetKey((k) => k + 1); }}
              className="flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-xs font-bold transition disabled:opacity-50"
            >
              <Sun className="w-4 h-4" />
              <span>Sudah Surut</span>
              <span className="px-1.5 py-0.5 rounded-full bg-emerald-200/80 text-[11px]">{report.receded_count}</span>
            </button>
          </div>
          <div className="flex items-start justify-between gap-2 pt-0.5">
            <p className="text-[10px] text-slate-400">
              Laporan berlaku 3 jam (diperpanjang +2 jam tiap konfirmasi Masih Banjir). Berubah menjadi <strong>Sudah Surut</strong> jika konfirmasi "Sudah Surut" &ge; 2.
            </p>
            {onFlag && (
              <button
                type="button"
                onClick={async () => { await onFlag(report, turnstileToken); setTsResetKey((k) => k + 1); }}
                className="inline-flex items-center gap-1 text-[10px] font-semibold text-slate-500 hover:text-red-600 shrink-0 transition"
                title="Laporkan foto sensitif, spam, atau laporan keliru ke pengelola"
              >
                <Flag className="w-3 h-3" />
                <span>Laporkan konten</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
