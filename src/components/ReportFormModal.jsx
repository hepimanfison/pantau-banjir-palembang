import React, { useState, useEffect } from 'react';
import { X, Megaphone, LocateFixed, MapPin, AlertTriangle, Send } from 'lucide-react';
import { checkPointInRiskZones, PALEMBANG_CENTER } from '../lib/geo';
import { compressImageFile } from '../lib/imageCompress';

export default function ReportFormModal({
  isOpen,
  pickedCoords,
  riskLayers,
  onClose,
  onStartPickOnMap,
  onSubmitReport,
  onToast
}) {
  const [lat, setLat] = useState(String(PALEMBANG_CENTER[0]));
  const [lng, setLng] = useState(String(PALEMBANG_CENTER[1]));
  const [locationName, setLocationName] = useState('');
  const [severity, setSeverity] = useState('medium');
  const [depth, setDepth] = useState(45);
  const [description, setDescription] = useState('');
  const [photoPreview, setPhotoPreview] = useState('');
  const [photoBlob, setPhotoBlob] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (pickedCoords) {
      setLat(String(pickedCoords.lat));
      setLng(String(pickedCoords.lng));
    }
  }, [pickedCoords]);

  if (!isOpen) return null;

  const numLat = parseFloat(lat);
  const numLng = parseFloat(lng);
  const inRiskZone = !Number.isNaN(numLat) && !Number.isNaN(numLng) && checkPointInRiskZones(numLat, numLng, riskLayers);

  const handleDepthChange = (val) => {
    const n = parseInt(val, 10) || 0;
    setDepth(n);
    if (n < 30) setSeverity('low');
    else if (n <= 70) setSeverity('medium');
    else setSeverity('high');
  };

  const handleSeverityChange = (val) => {
    setSeverity(val);
    if (val === 'low' && depth >= 30) setDepth(20);
    if (val === 'medium' && (depth < 30 || depth > 70)) setDepth(45);
    if (val === 'high' && depth <= 70) setDepth(85);
  };

  const handleUseGPS = () => {
    if (!navigator.geolocation) {
      onToast('Browser tidak mendukung GPS.', 'warning');
      return;
    }
    onToast('Mengambil koordinat GPS...', 'info');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLat(pos.coords.latitude.toFixed(6));
        setLng(pos.coords.longitude.toFixed(6));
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
    if (Number.isNaN(numLat) || Number.isNaN(numLng) || !locationName.trim()) {
      onToast('Lengkapi koordinat dan nama lokasi.', 'error');
      return;
    }
    setSubmitting(true);
    try {
      await onSubmitReport({
        location_name: locationName.trim(),
        latitude: numLat,
        longitude: numLng,
        severity,
        water_depth_cm: Number(depth) || 30,
        description: description.trim(),
        photoBlob,
        photoDataUrl: photoPreview
      });
      setLocationName('');
      setDescription('');
      setPhotoPreview('');
      setPhotoBlob(null);
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg max-h-[92vh] flex flex-col overflow-hidden border border-slate-200">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-blue-600 text-white flex items-center justify-center">
              <Megaphone className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-900">Kirim Laporan Banjir Warga</h2>
              <p className="text-[11px] text-slate-500">Deteksi zona rawan otomatis &amp; kompresi foto ringan</p>
            </div>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 rounded-lg hover:bg-slate-200 text-slate-500">
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 overflow-y-auto custom-scrollbar space-y-4">
          <div className="space-y-2">
            <label className="block text-xs font-bold text-slate-700">1. Titik Koordinat Lokasi *</label>
            <div className="grid grid-cols-2 gap-2">
              <button type="button" onClick={handleUseGPS} className="flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 text-xs font-semibold">
                <LocateFixed className="w-4 h-4" />
                Gunakan Lokasi Saya (GPS)
              </button>
              <button type="button" onClick={onStartPickOnMap} className="flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 text-xs font-semibold">
                <MapPin className="w-4 h-4" />
                Pilih Titik di Peta
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input type="number" step="any" required value={lat} onChange={(e) => setLat(e.target.value)} placeholder="Latitude" className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-mono" />
              <input type="number" step="any" required value={lng} onChange={(e) => setLng(e.target.value)} placeholder="Longitude" className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-mono" />
            </div>
            {inRiskZone && (
              <div className="px-3 py-2 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs font-semibold flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                <span>Terdeteksi: Berada di Zona Rawan Banjir Historis</span>
              </div>
            )}
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">2. Nama Lokasi / Patokan Jalan *</label>
            <input type="text" required value={locationName} onChange={(e) => setLocationName(e.target.value)} placeholder="Contoh: Jl. R. Soekamto depan PTC Mall" className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs" />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">3. Tingkat Keparahan *</label>
              <select value={severity} onChange={(e) => handleSeverityChange(e.target.value)} className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-xs bg-white">
                <option value="low">Rendah (&lt; 30 cm)</option>
                <option value="medium">Sedang (30 - 70 cm)</option>
                <option value="high">Tinggi (&gt; 70 cm)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Ketinggian Air (cm) *</label>
              <input type="number" min="5" max="300" required value={depth} onChange={(e) => handleDepthChange(e.target.value)} className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-xs" />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">4. Deskripsi Akses Jalan / Lalu Lintas *</label>
            <textarea rows={3} required value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Apakah motor/mobil masih bisa melintas?" className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs" />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">5. Unggah Foto (Otomatis Dikompres)</label>
            <input type="file" accept="image/*" onChange={handlePhotoChange} className="block w-full text-xs text-slate-500 file:mr-3 file:py-2 file:px-3 file:rounded-xl file:border-0 file:text-xs file:font-semibold file:bg-blue-50 file:text-blue-700" />
            {photoPreview && (
              <div className="mt-2 relative rounded-xl overflow-hidden border border-slate-200 h-32">
                <img src={photoPreview} alt="Pratinjau" className="w-full h-full object-cover" />
                <button type="button" onClick={() => { setPhotoPreview(''); setPhotoBlob(null); }} className="absolute top-2 right-2 bg-slate-900/70 text-white p-1 rounded-full">
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>

          <div className="pt-2 flex items-center justify-end gap-2 border-t border-slate-100">
            <button type="button" onClick={onClose} className="px-4 py-2.5 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100">Batal</button>
            <button type="submit" disabled={submitting} className="px-5 py-2.5 rounded-xl text-xs font-bold bg-blue-600 hover:bg-blue-700 text-white flex items-center gap-1.5 disabled:opacity-60">
              <Send className="w-3.5 h-3.5" />
              {submitting ? 'Mengirim...' : 'Kirim Laporan'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
