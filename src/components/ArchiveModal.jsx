import React, { useState, useEffect, useMemo } from 'react';
import {
  X, Archive, Download, AlertCircle, BarChart3, Clock, MapPin, RefreshCw, ShieldCheck
} from 'lucide-react';
import {
  ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid
} from 'recharts';
import { DataService } from '../lib/dataService';

function formatWib(iso) {
  if (!iso) return '-';
  try {
    return (
      new Date(iso).toLocaleString('id-ID', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        timeZone: 'Asia/Jakarta'
      }) + ' WIB'
    );
  } catch {
    return iso;
  }
}

function escapeCsvCell(val) {
  const s = val == null ? '' : String(val);
  // Cegah CSV formula injection (=, +, -, @ di awal sel)
  const safe = /^[=+\-@]/.test(s) ? `'${s}` : s;
  if (/[",\r\n]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

function normalizeLocationKey(name) {
  return String(name || 'Lokasi tidak disebutkan')
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

export default function ArchiveModal({ isOpen, onClose, onToast }) {
  const [days, setDays] = useState(90); // 30 | 90 | 0 (semua)
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const loadArchive = async (selectedDays) => {
    setLoading(true);
    setError('');
    try {
      const data = await DataService.fetchArchiveReports(selectedDays);
      setRows(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(err?.message || 'Gagal memuat arsip kejadian.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      loadArchive(days);
    }
  }, [isOpen, days]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const stats = useMemo(() => {
    const locMap = new Map();
    let maxDepth = 0;
    let recededOrExpired = 0;
    const nowMs = Date.now();

    for (const r of rows) {
      const depth = Number(r.water_depth_cm) || 0;
      if (depth > maxDepth) maxDepth = depth;
      const expMs = r.expires_at ? new Date(r.expires_at).getTime() : 0;
      if (r.status === 'receded' || (expMs && expMs <= nowMs)) {
        recededOrExpired += 1;
      }

      const key = normalizeLocationKey(r.location_name);
      const prev = locMap.get(key) || {
        key,
        name: r.location_name || 'Lokasi tidak disebutkan',
        count: 0,
        maxDepth: 0,
        verifiedCount: 0,
        lastReportedAt: r.created_at
      };
      prev.count += 1;
      if (depth > prev.maxDepth) prev.maxDepth = depth;
      if (r.is_verified) prev.verifiedCount += 1;
      if (new Date(r.created_at) > new Date(prev.lastReportedAt)) {
        prev.lastReportedAt = r.created_at;
      }
      locMap.set(key, prev);
    }

    const topLocations = Array.from(locMap.values())
      .sort((a, b) => b.count - a.count || b.maxDepth - a.maxDepth)
      .slice(0, 8)
      .map((item) => ({
        ...item,
        shortName: item.name.length > 26 ? `${item.name.slice(0, 25)}…` : item.name
      }));

    return {
      total: rows.length,
      uniqueLocations: locMap.size,
      maxDepth,
      recededOrExpired,
      topLocations
    };
  }, [rows]);

  const handleExportCsv = () => {
    if (!rows.length) {
      onToast?.('Belum ada data arsip untuk diekspor.', 'warning');
      return;
    }

    const headers = [
      'id',
      'waktu_mulai_wib',
      'waktu_berakhir_atau_surut_wib',
      'lokasi',
      'latitude_bulat',
      'longitude_bulat',
      'kedalaman_cm',
      'kategori_kedalaman',
      'tingkat',
      'status',
      'ditinjau_pengelola',
      'konfirmasi_masih_banjir',
      'konfirmasi_surut',
      'dalam_zona_rawan',
      'sumber'
    ];

    const lines = [
      headers.join(','),
      ...rows.map((r) => {
        const latRounded = Number.isFinite(Number(r.latitude)) ? Number(r.latitude).toFixed(4) : '';
        const lngRounded = Number.isFinite(Number(r.longitude)) ? Number(r.longitude).toFixed(4) : '';
        const source = r.is_verified
          ? 'Laporan warga (ditinjau pengelola)'
          : 'Laporan warga (belum diverifikasi)';
        return [
          r.id,
          formatWib(r.created_at),
          r.expires_at ? formatWib(r.expires_at) : '-',
          r.location_name || '',
          latRounded,
          lngRounded,
          r.water_depth_cm ?? '',
          r.depth_category || '',
          r.severity || '',
          r.status || '',
          r.is_verified ? 'ya' : 'tidak',
          r.still_flooded_count ?? 0,
          r.receded_count ?? 0,
          r.in_risk_zone ? 'ya' : 'tidak',
          source
        ]
          .map(escapeCsvCell)
          .join(',');
      })
    ];

    // UTF-8 BOM agar Excel membaca karakter Indonesia dengan rapi
    const csvContent = '\uFEFF' + lines.join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const today = new Date().toISOString().slice(0, 10);
    const a = document.createElement('a');
    a.href = url;
    a.download = `arsip-banjir-palembang-${today}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    onToast?.(`Berhasil mengunduh CSV terbuka (${rows.length} baris, tanpa data pribadi).`, 'success');
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-4xl max-h-[90vh] flex flex-col border border-slate-200 overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-blue-600/30 border border-blue-400/40 flex items-center justify-center">
              <Archive className="w-4 h-4 text-blue-300" />
            </div>
            <div>
              <h2 className="text-sm sm:text-base font-bold leading-tight">Arsip Kejadian &amp; Data Terbuka</h2>
              <p className="text-[11px] text-slate-300">
                Rekap historis laporan genangan warga Palembang — tanpa informasi pribadi
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup jendela arsip"
            className="p-1.5 rounded-lg hover:bg-white/10 text-slate-300 hover:text-white transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
          {/* Catatan Metodologi Wajib C2 */}
          <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-950 text-xs flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
            <div className="leading-relaxed">
              <strong>Catatan keterbatasan data:</strong> Jumlah laporan dalam arsip ini sangat dipengaruhi oleh jumlah pengguna yang aktif melapor, sehingga <strong>bukan ukuran pasti tingkat banjir</strong> di suatu kawasan. Ekspor CSV hanya memuat data anonim (tanpa identitas pelapor dan tanpa foto pribadi).
            </div>
          </div>

          {/* Filter Rentang Waktu & Tombol Ekspor CSV */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              {[
                { val: 30, label: '30 Hari' },
                { val: 90, label: '90 Hari' },
                { val: 0, label: 'Semua Waktu' }
              ].map((opt) => (
                <button
                  key={opt.val}
                  type="button"
                  onClick={() => setDays(opt.val)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition ${
                    days === opt.val
                      ? 'bg-slate-900 text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
              <button
                type="button"
                onClick={() => loadArchive(days)}
                disabled={loading}
                aria-label="Muat ulang arsip"
                className="p-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 disabled:opacity-50 transition"
              >
                <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
              </button>
            </div>

            <button
              type="button"
              onClick={handleExportCsv}
              disabled={loading || rows.length === 0}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-bold shadow-sm transition"
            >
              <Download className="w-4 h-4" />
              Unduh CSV Terbuka ({rows.length})
            </button>
          </div>

          {error && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-semibold">
              {error}
            </div>
          )}

          {/* Ringkasan KPI */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
              <p className="text-[11px] text-slate-500">Total Laporan</p>
              <p className="text-lg font-extrabold text-slate-900 mt-0.5">{stats.total}</p>
            </div>
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
              <p className="text-[11px] text-slate-500">Lokasi Dilaporkan</p>
              <p className="text-lg font-extrabold text-slate-900 mt-0.5">{stats.uniqueLocations}</p>
            </div>
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
              <p className="text-[11px] text-slate-500">Kedalaman Maks.</p>
              <p className="text-lg font-extrabold text-blue-700 mt-0.5">
                {stats.maxDepth > 0 ? `${stats.maxDepth} cm` : '-'}
              </p>
            </div>
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
              <p className="text-[11px] text-slate-500">Surut / Berakhir</p>
              <p className="text-lg font-extrabold text-emerald-700 mt-0.5">{stats.recededOrExpired}</p>
            </div>
          </div>

          {/* Grafik Lokasi Paling Sering Dilaporkan */}
          <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs sm:text-sm font-bold text-slate-900 flex items-center gap-1.5">
                <BarChart3 className="w-4 h-4 text-blue-600" />
                Titik Paling Sering Dilaporkan (Top 8)
              </h3>
              <span className="text-[10px] text-slate-400">Membantu evaluasi titik rawan genangan dari waktu ke waktu</span>
            </div>

            {loading ? (
              <div className="py-10 text-center text-xs text-slate-400">Memuat grafik arsip...</div>
            ) : stats.topLocations.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-500">
                Belum ada laporan pada rentang waktu ini. Data akan muncul otomatis begitu warga mengirim laporan.
              </div>
            ) : (
              <div className="w-full h-[240px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={stats.topLocations}
                    layout="vertical"
                    margin={{ top: 4, right: 20, left: 10, bottom: 4 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11, fill: '#475569' }} />
                    <YAxis
                      type="category"
                      dataKey="shortName"
                      width={150}
                      tick={{ fontSize: 11, fill: '#0f172a' }}
                    />
                    <Tooltip
                      formatter={(value, _name, item) => [
                        `${value} laporan (maks. ${item?.payload?.maxDepth || 0} cm)`,
                        'Frekuensi'
                      ]}
                      labelFormatter={(_label, payload) => payload?.[0]?.payload?.name || ''}
                    />
                    <Bar dataKey="count" fill="#2563eb" radius={[0, 6, 6, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>

          {/* Tabel Log Arsip Kejadian */}
          <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
            <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-slate-500" />
                Log Arsip Laporan ({rows.length} catatan terbaru)
              </h3>
              <span className="text-[10px] text-slate-500">Koordinat &amp; sumber anonim</span>
            </div>
            {rows.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">
                Belum ada catatan kejadian tersimpan pada rentang ini.
              </div>
            ) : (
              <div className="overflow-x-auto max-h-[280px]">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="bg-slate-50 sticky top-0 text-[11px] text-slate-600 border-b border-slate-200">
                    <tr>
                      <th className="py-2 px-3 font-semibold">Lokasi</th>
                      <th className="py-2 px-3 font-semibold">Waktu Mulai</th>
                      <th className="py-2 px-3 font-semibold">Surut / Berakhir</th>
                      <th className="py-2 px-3 font-semibold">Kedalaman</th>
                      <th className="py-2 px-3 font-semibold">Sumber</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {rows.slice(0, 100).map((r) => (
                      <tr key={r.id} className="hover:bg-slate-50/70">
                        <td className="py-2 px-3 font-semibold text-slate-900">
                          <div className="flex items-center gap-1.5">
                            <MapPin className="w-3 h-3 text-slate-400 shrink-0" />
                            <span>{r.location_name}</span>
                          </div>
                        </td>
                        <td className="py-2 px-3 text-slate-600 whitespace-nowrap">{formatWib(r.created_at)}</td>
                        <td className="py-2 px-3 text-slate-600 whitespace-nowrap">
                          {r.status === 'receded'
                            ? 'Dikonfirmasi surut'
                            : r.expires_at
                              ? formatWib(r.expires_at)
                              : '-'}
                        </td>
                        <td className="py-2 px-3 whitespace-nowrap font-bold text-slate-800">
                          {r.water_depth_cm ? `${r.water_depth_cm} cm` : '-'}
                        </td>
                        <td className="py-2 px-3 whitespace-nowrap">
                          {r.is_verified ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold">
                              <ShieldCheck className="w-3 h-3" /> Ditinjau
                            </span>
                          ) : (
                            <span className="text-[11px] text-slate-500">Laporan warga</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
