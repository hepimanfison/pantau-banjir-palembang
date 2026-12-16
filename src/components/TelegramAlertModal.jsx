import React, { useState } from 'react';
import { X, Bell, MapPin, LocateFixed, ExternalLink, ShieldCheck, Sparkles } from 'lucide-react';
import { HISTORICAL_HOTSPOTS } from '../lib/geo';

const BOT_USERNAME = (import.meta.env.VITE_TELEGRAM_BOT_USERNAME || '').replace(/^@/, '').trim();

export default function TelegramAlertModal({
  isOpen,
  onClose,
  userLocation,
  onToast
}) {
  const [label, setLabel] = useState('Rumah');
  const [radiusKm, setRadiusKm] = useState(2);
  const [selectedSource, setSelectedSource] = useState(userLocation ? 'current' : 'hotspot');
  const [hotspotId, setHotspotId] = useState(HISTORICAL_HOTSPOTS[0]?.id || '');
  const [customCoords, setCustomCoords] = useState(null);
  const [locating, setLocating] = useState(false);

  if (!isOpen) return null;

  const activeCoords = (() => {
    if (selectedSource === 'gps' && customCoords) return customCoords;
    if (selectedSource === 'current' && userLocation?.lat != null && userLocation?.lng != null) {
      return { lat: userLocation.lat, lng: userLocation.lng };
    }
    const hs = HISTORICAL_HOTSPOTS.find((h) => h.id === hotspotId) || HISTORICAL_HOTSPOTS[0];
    return { lat: hs.lat, lng: hs.lng };
  })();

  const handleGetGps = () => {
    if (!navigator.geolocation) {
      if (onToast) onToast('Browser tidak mendukung GPS.', 'warning');
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        const lat = Number(pos.coords.latitude.toFixed(4));
        const lng = Number(pos.coords.longitude.toFixed(4));
        setCustomCoords({ lat, lng });
        setSelectedSource('gps');
        if (onToast) onToast('Lokasi GPS berhasil diambil.', 'success');
      },
      () => {
        setLocating(false);
        if (onToast) onToast('Izin GPS ditolak. Pilih titik terdekat dari daftar.', 'warning');
      },
      { timeout: 6000 }
    );
  };

  const latInt = Math.round(activeCoords.lat * 1000);
  const lngInt = Math.round(activeCoords.lng * 1000);
  const safeLabel = (label.trim() || 'Rumah').replace(/[^a-zA-Z0-9]/g, '').slice(0, 20) || 'Rumah';
  const startPayload = `reg_${latInt}_${lngInt}_${radiusKm}_${safeLabel}`;
  const telegramUrl = BOT_USERNAME ? `https://t.me/${BOT_USERNAME}?start=${startPayload}` : '';

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="telegram-modal-title"
    >
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg max-h-[88vh] border border-slate-200 flex flex-col overflow-hidden">
        <div className="px-5 py-4 bg-gradient-to-r from-sky-700 to-blue-700 text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <Bell className="w-5 h-5 text-sky-200 shrink-0" />
            <div>
              <h2 id="telegram-modal-title" className="text-sm sm:text-base font-bold">
                Notifikasi Banjir via Telegram
              </h2>
              <p className="text-[11px] text-sky-100">
                Gratis • Potensi genangan &amp; laporan warga di sekitar lokasi Anda
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup pengaturan notifikasi Telegram"
            className="p-2 rounded-lg hover:bg-white/15 text-sky-100 hover:text-white transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto custom-scrollbar space-y-4 text-xs text-slate-700">
          <div className="bg-sky-50 border border-sky-200 rounded-xl p-3 flex items-start gap-2">
            <Sparkles className="w-4 h-4 text-sky-700 shrink-0 mt-0.5" />
            <p className="text-[11px] text-sky-900 leading-relaxed">
              Bot akan menyapa nama Telegram Anda dan merangkum kondisi banjir sekitar lokasi pantauan secara personal saat ada <strong>potensi genangan di titik rawan dalam radius Anda</strong> atau <strong>beberapa laporan warga</strong>. Peringatan BMKG bisa ditambah sendiri dengan mengetik <code>/bmkg</code> di bot.
            </p>
          </div>

          {/* 1. Nama Lokasi */}
          <div className="space-y-1">
            <label htmlFor="tg-label" className="block font-bold text-slate-800">
              1. Nama Lokasi Pantauan
            </label>
            <input
              id="tg-label"
              type="text"
              maxLength={20}
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="Contoh: Rumah, Kantor, Kampus"
              className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:border-blue-400 focus:outline-none text-xs"
            />
          </div>

          {/* 2. Pilih Titik Lokasi */}
          <div className="space-y-2">
            <p className="font-bold text-slate-800">2. Pilih Lokasi di Kota Palembang</p>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={handleGetGps}
                disabled={locating}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-[11px] font-semibold border transition ${
                  selectedSource === 'gps'
                    ? 'bg-blue-600 text-white border-blue-600'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                <LocateFixed className="w-3.5 h-3.5" />
                <span>{locating ? 'Mengambil GPS...' : 'Pakai GPS Saya'}</span>
              </button>

              {userLocation && (
                <button
                  type="button"
                  onClick={() => setSelectedSource('current')}
                  className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-[11px] font-semibold border transition ${
                    selectedSource === 'current'
                      ? 'bg-blue-600 text-white border-blue-600'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  <MapPin className="w-3.5 h-3.5" />
                  <span>Titik Cek Sekitar Saya</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => setSelectedSource('hotspot')}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-[11px] font-semibold border transition ${
                  selectedSource === 'hotspot'
                    ? 'bg-blue-600 text-white border-blue-600'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                <span>Pilih Titik Terdekat</span>
              </button>
            </div>

            {selectedSource === 'hotspot' && (
              <select
                aria-label="Pilih titik rawan terdekat"
                value={hotspotId}
                onChange={(e) => setHotspotId(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs"
              >
                {HISTORICAL_HOTSPOTS.map((hs) => (
                  <option key={hs.id} value={hs.id}>
                    {hs.name} ({hs.subDas})
                  </option>
                ))}
              </select>
            )}

            <p className="text-[10px] text-slate-500">
              Koordinat tersimpan dibulatkan ~100 m ({(latInt / 1000).toFixed(3)}, {(lngInt / 1000).toFixed(3)}) demi privasi Anda.
            </p>
          </div>

          {/* 3. Pilih Radius */}
          <div className="space-y-1.5">
            <p className="font-bold text-slate-800">3. Radius Pantauan</p>
            <div className="grid grid-cols-3 gap-2">
              {[1, 2, 5].map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setRadiusKm(r)}
                  className={`py-2 rounded-xl text-xs font-bold border transition ${
                    radiusKm === r
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {r} km
                </button>
              ))}
            </div>
          </div>

          {/* Privasi & Kontrol */}
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 text-[11px] text-slate-600 space-y-1">
            <p className="font-semibold text-slate-800 flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
              Kendali Penuh di Tangan Anda
            </p>
            <p>
              Potensi genangan maksimal 1 pesan tiap 12 jam, dan laporan warga maksimal 1 pesan per kejadian dalam 2 jam. Di Telegram Anda bisa ketik <code>/cek</code>, <code>/daftar</code>, <code>/jeda</code>, atau <code>/hapus_semua</code> kapan saja.
            </p>
          </div>

          {!BOT_USERNAME && (
            <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 text-[11px] text-amber-900">
              <strong>Info Pengelola:</strong> Bot Telegram sedang disiapkan. Tambahkan variabel <code>VITE_TELEGRAM_BOT_USERNAME</code> di Cloudflare Pages setelah membuat bot di <code>@BotFather</code> agar tombol aktivasi langsung mengarah ke bot Anda.
            </div>
          )}
        </div>

        <div className="px-5 py-3 border-t border-slate-100 bg-slate-50 flex items-center justify-end gap-2 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-2 rounded-xl bg-slate-200 hover:bg-slate-300 text-slate-800 text-xs font-bold transition"
          >
            Tutup
          </button>
          {BOT_USERNAME ? (
            <a
              href={telegramUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold shadow-sm transition"
            >
              <span>Aktifkan di Telegram</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          ) : (
            <button
              type="button"
              disabled
              className="px-4 py-2 rounded-xl bg-slate-300 text-slate-500 text-xs font-bold cursor-not-allowed"
            >
              Bot Belum Dihubungkan
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
