import React, { useState, useEffect } from 'react';
import { X, Megaphone, LocateFixed, MapPin, AlertTriangle, Send, ShieldAlert } from 'lucide-react';
import { titikRawanTerdekat } from '../lib/geo';
import { compressImageFile } from '../lib/imageCompress';
import TurnstileWidget from './TurnstileWidget';

const DEPTH_CHOICES = [
  { id: 'mata_kaki', label: 'Semata kaki', approx: 'sekitar 10 cm', depthCm: 10, severity: 'low', barH: 'h-2' },
  { id: 'betis', label: 'Sebetis', approx: 'sekitar 30 cm', depthCm: 30, severity: 'medium', barH: 'h-4' },
  { id: 'lutut', label: 'Selutut', approx: 'sekitar 50 cm', depthCm: 50, severity: 'medium', barH: 'h-6' },
  { id: 'paha_lebih', label: 'Sepaha atau lebih', approx: 'sekitar 70 cm+', depthCm: 75, severity: 'high', barH: 'h-8' },
  { id: 'tidak_tahu', label: 'Tidak tahu', approx: 'belum bisa diperkirakan', depthCm: 0, severity: 'medium', barH: 'h-3' }
];

function isInPalembangBounds(lat, lng) {
  return lat >= -3.2 && lat <= -2.8 && lng >= 104.5 && lng <= 105.0;
}

export default function ReportFormModal({
  isOpen,
  isPicking = false,
  pickedCoords,
  isOnline = true,
  requireVerification = false,
  onClose,
  onStartPickOnMap,
  onSubmitReport,
  onToast
}) {
  const [lat, setLat] = useState('');
  const [lng, setLng] = useState('');
  const [locationName, setLocationName] = useState('');
  const [depthCategory, setDepthCategory] = useState('');
  const [description, setDescription] = useState('');
  const [photoPreview, setPhotoPreview] = useState('');
  const [photoBlob, setPhotoBlob] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [turnstileToken, setTurnstileToken] = useState('');
  const [tsResetKey, setTsResetKey] = useState(0);
  const [submitError, setSubmitError] = useState('');

  useEffect(() => {
    if (pickedCoords) {
      setLat(String(pickedCoords.lat));
      setLng(String(pickedCoords.lng));
      setSubmitError('');
    }
  }, [pickedCoords]);

  if (!isOpen && !isPicking) return null;

  const numLat = parseFloat(lat);
  const numLng = parseFloat(lng);
  const hasCoords = lat !== '' && lng !== '' && !Number.isNaN(numLat) && !Number.isNaN(numLng);
  const coordsOutOfBounds = hasCoords && !isInPalembangBounds(numLat, numLng);
  const titikDekat = hasCoords && !coordsOutOfBounds ? titikRawanTerdekat(numLat, numLng) : null;
  // Saat offline laporan masuk antrean, verifikasi dilakukan ketika dikirim
  const needsToken = requireVerification && isOnline;
  const selectedDepth = DEPTH_CHOICES.find((d) => d.id === depthCategory) || null;

  const handleUseGPS = () => {
    if (!navigator.geolocation) {
      onToast('Browser tidak mendukung GPS. Gunakan "Pilih Titik di Peta".', 'warning');
      return;
    }
    onToast('Mengambil koordinat GPS...', 'info');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLat(pos.coords.latitude.toFixed(6));
        setLng(pos.coords.longitude.toFixed(6));
        setSubmitError('');
        onToast('Koordinat GPS berhasil diambil!', 'success');
      },
      () => onToast('Izin GPS ditolak. Gunakan "Pilih Titik di Peta".', 'warning'),
      { timeout: 6000 }
    );
  };

  const handlePhotoChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const { blob, dataUrl } = await compressImageFile(file);
      setPhotoBlob(blob);
      setPhotoPreview(dataUrl);
    } catch {
      onToast('Gagal memproses foto.', 'error');
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitError('');

    if (!hasCoords) {
      setSubmitError('Pilih lokasi banjir terlebih dahulu lewat GPS atau "Pilih Titik di Peta".');
      return;
    }
    if (coordsOutOfBounds) {
      setSubmitError('Koordinat berada di luar area Kota Palembang. Pastikan pin berada di wilayah Palembang.');
      return;
    }
    if (!locationName.trim()) {
      setSubmitError('Isi nama lokasi atau patokan jalan.');
      return;
    }
    if (!selectedDepth) {
      setSubmitError('Pilih perkiraan ketinggian air terlebih dahulu.');
      return;
    }

    if (needsToken && !turnstileToken) {
      setSubmitError('Selesaikan verifikasi anti-bot terlebih dahulu.');
      return;
    }

    setSubmitting(true);
    try {
      const finalDesc = description.trim()
        ? (selectedDepth.id === 'tidak_tahu' ? `[Tinggi air: Tidak tahu] ${description.trim()}` : description.trim())
        : (selectedDepth.id === 'tidak_tahu' ? 'Tinggi air belum bisa diperkirakan.' : `Perkiraan tinggi air: ${selectedDepth.label.toLowerCase()} (${selectedDepth.approx}).`);

      await onSubmitReport({
        location_name: locationName.trim(),
        latitude: numLat,
        longitude: numLng,
        depth_category: selectedDepth.id,
        severity: selectedDepth.severity,
        water_depth_cm: selectedDepth.depthCm,
        description: finalDesc,
        photoBlob,
        turnstileToken,
        photoDataUrl: photoPreview
      });
      setLat('');
      setLng('');
      setLocationName('');
      setDepthCategory('');
      setDescription('');
      setPhotoPreview('');
      setPhotoBlob(null);
      setSubmitError('');
      onClose();
    } catch (err) {
      // Pertahankan isi form jika pengiriman gagal agar pengguna bisa mencoba lagi
      setSubmitError(err?.message || 'Gagal mengirim laporan. Data formulir tetap tersimpan, silakan coba lagi.');
    } finally {
      // Token sekali pakai: minta yang baru, baik berhasil maupun gagal
      setTurnstileToken('');
      setTsResetKey((k) => k + 1);
      setSubmitting(false);
    }
  };

  return (
    // Saat memilih titik di peta, form hanya disembunyikan supaya verifikasi tidak mulai dari awal lagi
    <div aria-hidden={!isOpen} className={`${isOpen ? '' : 'invisible pointer-events-none'} fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4`}>
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg max-h-[92vh] flex flex-col overflow-hidden border border-slate-200">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-blue-600 text-white flex items-center justify-center">
              <Megaphone className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-900">Kirim Laporan Banjir Warga</h2>
              <p className="text-[11px] text-slate-500">Pilih lokasi dan perkiraan ketinggian air</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup form laporan"
            className="p-2 rounded-lg hover:bg-slate-200 text-slate-500 min-w-[44px] min-h-[44px] flex items-center justify-center"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 overflow-y-auto custom-scrollbar space-y-4">
          <div className="space-y-2">
            <span className="block text-xs font-bold text-slate-700">1. Lokasi Kejadian *</span>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={handleUseGPS}
                className="flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 text-xs font-semibold min-h-[44px]"
              >
                <LocateFixed className="w-4 h-4" />
                Gunakan GPS
              </button>
              <button
                type="button"
                onClick={onStartPickOnMap}
                className="flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 text-xs font-semibold min-h-[44px]"
              >
                <MapPin className="w-4 h-4" />
                Pilih Titik di Peta
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                step="any"
                aria-label="Latitude lokasi"
                value={lat}
                onChange={(e) => setLat(e.target.value)}
                placeholder="Latitude (belum dipilih)"
                className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-mono"
              />
              <input
                type="number"
                step="any"
                aria-label="Longitude lokasi"
                value={lng}
                onChange={(e) => setLng(e.target.value)}
                placeholder="Longitude (belum dipilih)"
                className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-mono"
              />
            </div>
            {coordsOutOfBounds && (
              <div className="px-3 py-2 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-semibold">
                Koordinat di luar area Kota Palembang. Silakan pilih titik di dalam peta Palembang.
              </div>
            )}
            {titikDekat?.dekat && (
              <div className="px-3 py-2 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs font-semibold flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                <span>Dekat titik rawan: {titikDekat.name}</span>
              </div>
            )}
          </div>

          <div>
            <label htmlFor="report-location-name" className="block text-xs font-bold text-slate-700 mb-1">
              2. Nama Lokasi / Patokan Jalan *
            </label>
            <input
              id="report-location-name"
              type="text"
              value={locationName}
              onChange={(e) => setLocationName(e.target.value)}
              placeholder="Contoh: Jl. R. Soekamto depan PTC Mall"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs min-h-[44px]"
            />
          </div>

          <div className="space-y-2">
            <span className="block text-xs font-bold text-slate-700">3. Perkiraan Ketinggian Air *</span>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {DEPTH_CHOICES.map((opt) => {
                const active = depthCategory === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setDepthCategory(opt.id)}
                    className={`p-2.5 rounded-xl border text-left transition min-h-[56px] flex items-center gap-2.5 ${
                      active
                        ? 'border-blue-600 bg-blue-50 ring-2 ring-blue-500/30'
                        : 'border-slate-200 bg-white hover:bg-slate-50'
                    }`}
                  >
                    <div className="w-3 h-9 bg-slate-100 rounded-full flex items-end overflow-hidden shrink-0">
                      <div className={`w-full rounded-full ${opt.barH} ${active ? 'bg-blue-600' : 'bg-sky-400'}`} />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-slate-900 leading-tight">{opt.label}</p>
                      <p className="text-[10px] text-slate-500 leading-tight mt-0.5">{opt.approx}</p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label htmlFor="report-description" className="block text-xs font-bold text-slate-700 mb-1">
              4. Keterangan Kondisi Jalan <span className="font-normal text-slate-400">(opsional)</span>
            </label>
            <textarea
              id="report-description"
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Contoh: Genangan di lajur kiri, arus cukup deras."
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="report-photo" className="block text-xs font-bold text-slate-700">
              5. Unggah Foto <span className="font-normal text-slate-400">(opsional, otomatis dikompres)</span>
            </label>
            <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-xl p-2 flex items-start gap-1.5">
              <ShieldAlert className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
              <span>Utamakan keselamatan. Jangan mendekati air untuk mengambil foto. Hindari memotret wajah atau pelat nomor. Foto tampil setelah ditinjau pengelola.</span>
            </p>
            <input
              id="report-photo"
              type="file"
              accept="image/*"
              onChange={handlePhotoChange}
              className="block w-full text-xs text-slate-500 file:mr-3 file:py-2 file:px-3 file:rounded-xl file:border-0 file:text-xs file:font-semibold file:bg-blue-50 file:text-blue-700"
            />
            {photoPreview && (
              <div className="mt-2 relative rounded-xl overflow-hidden border border-slate-200 h-32">
                <img src={photoPreview} alt="Pratinjau foto laporan" className="w-full h-full object-cover" />
                <button
                  type="button"
                  onClick={() => { setPhotoPreview(''); setPhotoBlob(null); }}
                  aria-label="Hapus pratinjau foto"
                  className="absolute top-2 right-2 bg-slate-900/70 text-white p-1.5 rounded-full"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>

          {needsToken && <TurnstileWidget resetKey={tsResetKey} onToken={setTurnstileToken} />}
          {needsToken && !turnstileToken && (
            <p className="text-[11px] text-slate-500">
              Verifikasi anti-bot berjalan otomatis dan bisa lebih lama di jaringan lambat. Sambil menunggu, lengkapi isian di atas.
            </p>
          )}

          {submitError && (
            <div className="px-3 py-2.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-semibold">
              {submitError}
            </div>
          )}

          <div className="pt-2 flex items-center justify-end gap-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100 min-h-[44px]"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={submitting || (needsToken && !turnstileToken)}
              className="px-5 py-2.5 rounded-xl text-xs font-bold bg-blue-600 hover:bg-blue-700 text-white flex items-center gap-1.5 disabled:opacity-60 min-h-[44px]"
            >
              <Send className="w-3.5 h-3.5" />
              {submitting ? 'Mengirim...' : needsToken && !turnstileToken ? 'Menunggu verifikasi' : submitError ? 'Coba Kirim Lagi' : 'Kirim Laporan'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
