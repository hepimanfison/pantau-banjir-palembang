import React, { useState, useMemo, useEffect } from 'react';
import {
  ArrowLeft, Download, RotateCcw, LogOut, FileText,
  AlertCircle, Clock, CheckCircle2, Search, Trash2
} from 'lucide-react';
import {
  ResponsiveContainer, ComposedChart, Bar, Line, XAxis, YAxis,
  CartesianGrid, Tooltip, Legend
} from 'recharts';
import { RISK_STYLE_MAP, getSeverityMeta } from '../lib/geo';
import { isSupabaseConfigured } from '../lib/supabase';
import { DataService } from '../lib/dataService';

export default function AdminDashboard({
  reports,
  riskLayers,
  weather,
  onBack,
  onLogout,
  onToggleVerify,
  onChangeStatus,
  onHideReport,
  onUnhideReport,
  onDeleteReport,
  onUploadGeoJSON,
  onToggleRiskLayer,
  onDeleteRiskLayer,
  onResetLocal,
  onToast
}) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [layerName, setLayerName] = useState('');
  const [layerRisk, setLayerRisk] = useState('high');
  const [layerFile, setLayerFile] = useState(null);
  const [flags, setFlags] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);
  const [hidden, setHidden] = useState([]);
  const [photos, setPhotos] = useState({});
  const [telegram, setTelegram] = useState(null);
  const [tautanTelegram, setTautanTelegram] = useState('');
  const [sibukTelegram, setSibukTelegram] = useState(false);

  const loadModeration = async () => {
    try {
      const res = await DataService.fetchModerationQueue();
      setFlags(res.flags || []);
      setAuditLogs(res.auditLogs || []);
      setHidden(res.hidden || []);
      setTelegram(res.telegram || null);
      setPhotos(Object.fromEntries((res.photos || []).map((p) => [p.report_id, p.url])));
    } catch (err) {
      onToast(err?.message || 'Gagal memuat antrean moderasi.', 'error');
    }
  };

  useEffect(() => {
    loadModeration();
  }, []);

  const aturTelegram = async (action) => {
    setSibukTelegram(true);
    try {
      const res = await DataService.aturTelegramPengelola(action);
      setTautanTelegram(res.url || '');
      if (action === 'telegram_unlink') onToast('Telegram pengelola diputus.', 'info');
      await loadModeration();
    } catch (err) {
      onToast(err?.message || 'Gagal mengatur Telegram pengelola.', 'error');
    } finally {
      setSibukTelegram(false);
    }
  };

  // Jalankan tindakan, lalu muat ulang antrean & log supaya catatannya langsung terlihat
  const act = async (fn, ...args) => {
    await fn(...args);
    await loadModeration();
  };

  const stats = useMemo(() => ({
    total: reports.length,
    active: reports.filter((r) => r.status === 'active').length,
    unverified: reports.filter((r) => !r.is_verified).length,
    receded: reports.filter((r) => r.status === 'receded').length
  }), [reports]);

  const chartData = useMemo(() => {
    const dates = weather.dailyDates || [];
    const rain = weather.dailyRainMm || [];
    return dates.map((dStr, idx) => ({
      tanggal: new Date(dStr + 'T00:00:00').toLocaleDateString('id-ID', { day: '2-digit', month: 'short' }),
      curahHujan: rain[idx] ?? 0,
      jumlahLaporan: reports.filter((r) => (r.created_at || '').slice(0, 10) === dStr).length
    }));
  }, [weather, reports]);

  const filteredReports = useMemo(() => {
    const q = search.toLowerCase();
    return [...reports]
      .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
      .filter((r) => {
        const match = !q || r.location_name.toLowerCase().includes(q) || (r.description || '').toLowerCase().includes(q);
        if (!match) return false;
        if (statusFilter === 'active') return r.status === 'active';
        if (statusFilter === 'receded') return r.status === 'receded';
        if (statusFilter === 'unverified') return !r.is_verified;
        if (statusFilter === 'verified') return r.is_verified;
        return true;
      });
  }, [reports, search, statusFilter]);

  const handleExportCSV = () => {
    const headers = ['ID', 'Waktu', 'Lokasi', 'Latitude', 'Longitude', 'Keparahan', 'Tinggi Air (cm)', 'Status', 'Terverifikasi', 'Dekat Titik Rawan', 'Masih Banjir', 'Sudah Surut', 'Deskripsi'];
    const rows = [headers.join(',')];
    reports.forEach((r) => {
      rows.push([
        r.id, r.created_at, `"${(r.location_name || '').replace(/"/g, '""')}"`,
        r.latitude, r.longitude, r.severity, r.water_depth_cm, r.status,
        r.is_verified ? 'Ya' : 'Tidak', r.in_risk_zone ? 'Ya' : 'Tidak',
        r.still_flooded_count, r.receded_count, `"${(r.description || '').replace(/"/g, '""')}"`
      ].join(','));
    });
    const blob = new Blob([rows.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `rekap_banjir_palembang_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    onToast('Rekap CSV berhasil diunduh.', 'success');
  };

  const handleGeoSubmit = (e) => {
    e.preventDefault();
    if (!layerName.trim() || !layerFile) return;
    const reader = new FileReader();
    reader.onload = async (ev) => {
      try {
        const parsed = JSON.parse(ev.target.result);
        if (!parsed?.type) throw new Error('Invalid GeoJSON');
        await onUploadGeoJSON({ layer_name: layerName.trim(), risk_level: layerRisk, geojson_data: parsed });
        setLayerName('');
        setLayerFile(null);
      } catch {
        onToast('Format file GeoJSON tidak valid.', 'error');
      }
    };
    reader.readAsText(layerFile);
  };

  return (
    <div className="fixed inset-0 z-40 bg-slate-100 overflow-y-auto custom-scrollbar">
      <header className="sticky top-0 z-20 bg-white border-b border-slate-200 px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3 shadow-sm">
        <div className="flex items-center gap-3">
          <button type="button" onClick={onBack} className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold">
            <ArrowLeft className="w-4 h-4" />
            Peta Publik
          </button>
          <div>
            <h1 className="text-sm sm:text-base font-bold text-slate-900 flex items-center gap-2">
              Dashboard Admin &amp; Analitik Risiko
              <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${isSupabaseConfigured ? 'bg-emerald-100 text-emerald-800 border-emerald-200' : 'bg-amber-100 text-amber-800 border-amber-200'}`}>
                {isSupabaseConfigured ? 'Supabase Produksi (Data Real)' : 'Mode Lokal (Fallback)'}
              </span>
            </h1>
            <p className="text-[11px] text-slate-500">Moderasi laporan warga, korelasi curah hujan 7 hari, dan layer GeoJSON</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={handleExportCSV} className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 text-xs font-bold">
            <Download className="w-4 h-4" />
            Unduh CSV
          </button>
          {!isSupabaseConfigured && (
            <button type="button" onClick={onResetLocal} className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 hover:bg-red-50 text-slate-700 hover:text-red-700 border border-slate-200 text-xs font-semibold">
              <RotateCcw className="w-3.5 h-3.5" />
              Reset Simulasi
            </button>
          )}
          <button type="button" onClick={onLogout} className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold">
            <LogOut className="w-3.5 h-3.5" />
            Keluar
          </button>
        </div>
      </header>

      <main className="max-w-7xl mx-auto p-4 sm:p-6 space-y-6">
        {/* 4 KPI Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          {[
            { label: 'Total Laporan Masuk', value: stats.total, icon: FileText, color: 'text-slate-900', bg: 'bg-blue-50 text-blue-600' },
            { label: 'Titik Banjir Aktif', value: stats.active, icon: AlertCircle, color: 'text-red-600', bg: 'bg-red-50 text-red-600' },
            { label: 'Belum Diverifikasi', value: stats.unverified, icon: Clock, color: 'text-amber-600', bg: 'bg-amber-50 text-amber-600' },
            { label: 'Titik Sudah Surut', value: stats.receded, icon: CheckCircle2, color: 'text-emerald-600', bg: 'bg-emerald-50 text-emerald-600' }
          ].map((k) => (
            <div key={k.label} className="bg-white rounded-2xl p-4 border border-slate-200 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-500">{k.label}</span>
                <div className={`w-8 h-8 rounded-xl flex items-center justify-center ${k.bg}`}>
                  <k.icon className="w-4 h-4" />
                </div>
              </div>
              <p className={`text-2xl font-extrabold mt-2 ${k.color}`}>{k.value}</p>
            </div>
          ))}
        </div>

        {/* Recharts ComposedChart + GeoJSON Manager */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-7 bg-white rounded-2xl p-5 border border-slate-200 shadow-sm">
            <h2 className="text-sm font-bold text-slate-900">Korelasi Curah Hujan vs Laporan Banjir (7 Hari Terakhir)</h2>
            <p className="text-xs text-slate-500 mb-4">Curah hujan harian Open-Meteo (mm) dibandingkan jumlah laporan warga per hari</p>
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="tanggal" tick={{ fontSize: 11 }} />
                  <YAxis yAxisId="left" tick={{ fontSize: 11 }} label={{ value: 'Hujan (mm)', angle: -90, position: 'insideLeft', style: { fontSize: 11 } }} />
                  <YAxis yAxisId="right" orientation="right" allowDecimals={false} tick={{ fontSize: 11 }} label={{ value: 'Laporan', angle: 90, position: 'insideRight', style: { fontSize: 11 } }} />
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Bar yAxisId="left" dataKey="curahHujan" name="Curah Hujan (mm)" fill="#3b82f6" radius={[6, 6, 0, 0]} />
                  <Line yAxisId="right" type="monotone" dataKey="jumlahLaporan" name="Jumlah Laporan Warga" stroke="#ef4444" strokeWidth={3} dot={{ r: 4 }} />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="lg:col-span-5 bg-white rounded-2xl p-5 border border-slate-200 shadow-sm flex flex-col">
            <h2 className="text-sm font-bold text-slate-900">Manajemen Layer Risiko (Upload GeoJSON)</h2>
            <p className="text-xs text-slate-500 mb-3">Unggah file .geojson (mis. ekspor inaRISK BNPB Palembang) ke peta &amp; deteksi otomatis</p>
            <form onSubmit={handleGeoSubmit} className="space-y-3 bg-slate-50 p-3.5 rounded-xl border border-slate-200/80 mb-4">
              <div className="grid grid-cols-2 gap-2">
                <input type="text" required value={layerName} onChange={(e) => setLayerName(e.target.value)} placeholder="Nama Layer" className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs bg-white" />
                <select value={layerRisk} onChange={(e) => setLayerRisk(e.target.value)} className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs bg-white">
                  <option value="high">Tinggi (Merah)</option>
                  <option value="medium">Sedang (Oranye)</option>
                  <option value="low">Rendah (Kuning)</option>
                </select>
              </div>
              <input type="file" accept=".geojson,.json" required onChange={(e) => setLayerFile(e.target.files?.[0] || null)} className="block w-full text-xs text-slate-500 file:mr-2 file:py-1.5 file:px-2.5 file:rounded-lg file:border-0 file:bg-blue-600 file:text-white file:text-xs file:font-semibold" />
              <div className="flex justify-end">
                <button type="submit" className="px-3.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold">Unggah Layer</button>
              </div>
            </form>

            <div className="flex-1 overflow-y-auto custom-scrollbar max-h-48 space-y-2">
              {riskLayers.map((lyr) => {
                const cfg = RISK_STYLE_MAP[lyr.risk_level] || RISK_STYLE_MAP.medium;
                return (
                  <div key={lyr.id} className="flex items-center justify-between gap-2 p-2.5 rounded-xl border border-slate-200 bg-slate-50/70">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="w-3 h-3 rounded-sm shrink-0" style={{ background: cfg.color }} />
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-slate-800 truncate">{lyr.layer_name}</p>
                        <p className="text-[10px] text-slate-500">{cfg.label}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1">
                      <button type="button" onClick={() => onToggleRiskLayer(lyr)} className={`px-2 py-1 rounded-lg text-[10px] font-semibold ${lyr.is_active ? 'bg-blue-100 text-blue-700' : 'bg-slate-200 text-slate-600'}`}>
                        {lyr.is_active ? 'Aktif' : 'Mati'}
                      </button>
                      <button type="button" onClick={() => onDeleteRiskLayer(lyr.id)} className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50">
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Moderation Table */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="p-4 sm:p-5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold text-slate-900">Tabel Moderasi Laporan Banjir</h2>
              <p className="text-xs text-slate-500">Verifikasi lapangan, ubah keparahan/status surut, atau hapus laporan</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input type="text" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Cari lokasi..." className="pl-8 pr-3 py-2 rounded-xl border border-slate-200 text-xs w-52" />
              </div>
              <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white">
                <option value="all">Semua Status</option>
                <option value="active">Aktif</option>
                <option value="receded">Sudah Surut</option>
                <option value="unverified">Belum Diverifikasi</option>
                <option value="verified">Terverifikasi</option>
              </select>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase text-slate-500">
                  <th className="py-3 px-4">Waktu</th>
                  <th className="py-3 px-4">Lokasi &amp; Zona</th>
                  <th className="py-3 px-4">Keparahan &amp; Status</th>
                  <th className="py-3 px-4">Validasi Warga</th>
                  <th className="py-3 px-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {filteredReports.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-slate-400">Belum ada laporan yang cocok.</td>
                  </tr>
                ) : (
                  filteredReports.map((rep) => {
                    const meta = getSeverityMeta(rep.severity, rep.status);
                    const val = rep.status === 'receded' ? 'receded' : rep.severity;
                    return (
                      <tr key={rep.id} className="hover:bg-slate-50/70">
                        <td className="py-3 px-4 whitespace-nowrap text-slate-500">
                          <div className="font-medium text-slate-800">{new Date(rep.created_at).toLocaleString('id-ID', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}</div>
                          <div className="text-[10px] font-mono text-slate-400">{Number(rep.latitude).toFixed(4)}, {Number(rep.longitude).toFixed(4)}</div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-bold text-slate-900">{rep.location_name}</div>
                          <div className="flex gap-1 mt-1">
                            {rep.in_risk_zone && <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-semibold">Dekat titik rawan</span>}
                            {rep.is_verified && <span className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-700 text-[10px] font-semibold">Terverifikasi</span>}
                          </div>
                          {photos[rep.id] && (
                            <a href={photos[rep.id]} target="_blank" rel="noopener noreferrer" className="inline-block mt-1 text-[11px] font-semibold text-blue-700 underline">
                              {rep.is_verified ? 'Lihat foto' : 'Tinjau foto (belum dipublikasikan)'}
                            </a>
                          )}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <div className="flex items-center gap-2">
                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${meta.badgeClass}`}>{rep.water_depth_cm} cm</span>
                            <select value={val} aria-label={`Ubah status ${rep.location_name}`} onChange={(e) => act(onChangeStatus, rep.id, e.target.value)} className="px-2 py-1 rounded-lg border border-slate-200 text-[11px] bg-white">
                              <option value="high">Aktif - Tinggi</option>
                              <option value="medium">Aktif - Sedang</option>
                              <option value="low">Aktif - Rendah</option>
                              <option value="receded">Sudah Surut</option>
                            </select>
                          </div>
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <span className="px-2 py-0.5 rounded-md bg-red-50 text-red-700 font-semibold mr-1.5">Banjir: {rep.still_flooded_count}</span>
                          <span className="px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 font-semibold">Surut: {rep.receded_count}</span>
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap text-right">
                          <button type="button" onClick={() => act(onToggleVerify, rep)} className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold mr-1.5 ${rep.is_verified ? 'bg-amber-50 text-amber-800 border border-amber-200' : 'bg-emerald-600 text-white'}`}>
                            {rep.is_verified ? 'Batal Verifikasi' : 'Verifikasi'}
                          </button>
                          <button type="button" onClick={() => act(onHideReport, rep.id)} className="px-2.5 py-1.5 rounded-lg text-[11px] font-semibold mr-1.5 bg-slate-100 text-slate-700 border border-slate-200">
                            Sembunyikan
                          </button>
                          <button type="button" aria-label={`Hapus laporan ${rep.location_name}`} onClick={() => { if (window.confirm('Hapus laporan ini permanen? Tindakan ini tidak bisa dibatalkan.')) act(onDeleteReport, rep); }} className="p-1.5 rounded-lg bg-red-50 text-red-600 border border-red-200">
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Tinjauan lewat Telegram */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-sm font-bold text-slate-900">Tinjau lewat Telegram</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {telegram?.terhubung
                ? `Terhubung dengan akun ${telegram.nama || 'Telegram Anda'}. Laporan berfoto dan aduan warga dikirim ke sana dengan tombol keputusan.`
                : tautanTelegram
                  ? 'Buka tautan, tekan Start di Telegram, lalu kembali dan klik Cek status. Tautan berlaku 10 menit dan hanya sekali pakai.'
                  : 'Terima laporan berfoto dan aduan warga di Telegram, lalu putuskan dengan satu ketukan.'}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {telegram?.terhubung ? (
              <button type="button" disabled={sibukTelegram} onClick={() => aturTelegram('telegram_unlink')} className="px-3.5 py-2 min-h-[44px] rounded-xl border border-slate-300 text-xs font-bold text-slate-700 disabled:opacity-60">
                Putuskan
              </button>
            ) : tautanTelegram ? (
              <>
                <a href={tautanTelegram} target="_blank" rel="noopener noreferrer" className="px-3.5 py-2 min-h-[44px] flex items-center rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold">
                  Buka Telegram
                </a>
                <button type="button" onClick={loadModeration} className="px-3.5 py-2 min-h-[44px] rounded-xl border border-slate-300 text-xs font-bold text-slate-700">
                  Cek status
                </button>
              </>
            ) : (
              <button type="button" disabled={sibukTelegram} onClick={() => aturTelegram('telegram_link')} className="px-3.5 py-2 min-h-[44px] rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold disabled:opacity-60">
                {sibukTelegram ? 'Menyiapkan...' : 'Hubungkan Telegram'}
              </button>
            )}
          </div>
        </div>

        {/* Antrean Moderasi (report_flags) & Log Audit Pengelola */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900">Laporan Konten Warga (report_flags)</h2>
              <button type="button" onClick={loadModeration} className="text-[11px] font-semibold text-blue-600 hover:underline">
                Muat ulang
              </button>
            </div>
            {flags.length === 0 ? (
              <p className="text-xs text-slate-500">Belum ada laporan konten yang menunggu tinjauan.</p>
            ) : (
              <div className="space-y-2 max-h-56 overflow-y-auto">
                {flags.map((f) => (
                  <div key={f.id} className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-slate-800 truncate">{f.reason}</p>
                      <p className="text-[10px] text-slate-500">{f.flood_reports?.location_name || `ID ${String(f.report_id).slice(0, 8)}…`}</p>
                    </div>
                    {f.flood_reports?.status === 'hidden' ? (
                      <span className="text-[11px] font-semibold text-slate-500 shrink-0">Sudah disembunyikan</span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => act(onHideReport, f.report_id)}
                        className="px-2.5 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-[11px] font-bold shrink-0"
                      >
                        Sembunyikan
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 space-y-2.5">
            <h2 className="text-sm font-bold text-slate-900">Log Audit Tindakan Pengelola (admin_audit_logs)</h2>
            {auditLogs.length === 0 ? (
              <p className="text-xs text-slate-500">Belum ada catatan tindakan moderasi.</p>
            ) : (
              <div className="space-y-1.5 max-h-56 overflow-y-auto">
                {auditLogs.map((log) => (
                  <div key={log.id} className="p-2 rounded-lg bg-slate-50 border border-slate-100 text-[11px] flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-800">{log.action} ({log.target_table})</span>
                    <span className="text-slate-500">{new Date(log.created_at).toLocaleString('id-ID')}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {hidden.length > 0 && (
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 space-y-2 lg:col-span-2">
              <h2 className="text-sm font-bold text-slate-900">Laporan yang disembunyikan</h2>
              {hidden.map((h) => (
                <div key={h.id} className="p-2 rounded-lg bg-slate-50 border border-slate-100 text-xs flex items-center justify-between gap-2">
                  <span className="truncate">{h.location_name}</span>
                  <button type="button" onClick={() => act(onUnhideReport, h.id)} className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-[11px] font-semibold shrink-0">
                    Tampilkan lagi
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </main>

    </div>
  );
}
