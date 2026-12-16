import React, { useMemo, useState } from 'react';
import {
  X,
  HeartPulse,
  ShieldAlert,
  Hospital,
  ExternalLink,
  Navigation,
  MapPin,
  Droplets,
  Bug,
  Activity,
  CheckCircle2,
  AlertTriangle
} from 'lucide-react';
import { HEALTH_AND_EVAC_FACILITIES, haversineKm } from '../lib/geo';

const PHASES = [
  {
    id: 'sebelum',
    label: 'Sebelum Banjir',
    items: [
      'Simpan obat rutin keluarga, dokumen penting, dan perlengkapan P3K dasar dalam wadah kedap air di tempat tinggi.',
      'Siapkan persediaan air minum bersih dan makanan siap santap yang tidak mudah rusak untuk 2–3 hari.',
      'Catat lokasi puskesmas, IGD rumah sakit terdekat, serta nomor darurat Palembang (112, BPBD 0821-6447-3403, Basarnas 115).'
    ]
  },
  {
    id: 'saat',
    label: 'Saat Banjir',
    items: [
      'Hindari kontak langsung kulit—terutama jika ada luka terbuka—dengan air banjir atau genangan berlumpur.',
      'Gunakan alas kaki tertutup (sepatu bot) dan sarung tangan bila terpaksa melintas atau mengevakuasi barang.',
      'Konsumsi hanya air minum yang sudah dimasak mendidih atau air kemasan tersegel; cuci tangan pakai sabun sebelum makan.',
      'Matikan aliran listrik rumah sebelum air masuk untuk mencegah risiko sengatan listrik.'
    ]
  },
  {
    id: 'setelah',
    label: 'Setelah Banjir',
    items: [
      'Bersihkan rumah, lantai, dan perabot yang terendam menggunakan air bersih dan disinfektan dengan tetap memakai sarung tangan serta sepatu bot.',
      'Buang makanan, bahan pangan, atau obat yang sempat terendam air banjir.',
      'Kuras dan tutup tempat penampungan air, serta bersihkan genangan sisa (3M Plus) agar tidak menjadi sarang nyamuk.',
      'Segera cuci kaki, tangan, dan bagian tubuh yang terkena lumpur dengan sabun dan air mengalir.'
    ]
  }
];

const DISEASES = [
  {
    id: 'leptospirosis',
    title: 'Leptospirosis',
    icon: Activity,
    accent: 'border-red-200 bg-red-50/70',
    badge: 'bg-red-100 text-red-800',
    transmission: 'Bakteri Leptospira dari urine tikus/hewan yang terbawa air banjir atau lumpur, masuk melalui luka lecet atau selaput lendir.',
    prevention: 'Hindari berjalan tanpa alas kaki di genangan/lumpur, tutup luka dengan plester kedap air, segera mandi/cuci dengan sabun setelah terpapar.'
  },
  {
    id: 'diare',
    title: 'Diare & Penyakit Saluran Cerna',
    icon: Droplets,
    accent: 'border-amber-200 bg-amber-50/70',
    badge: 'bg-amber-100 text-amber-800',
    transmission: 'Air minum atau makanan yang terkontaminasi air banjir dan sanitasi yang terganggu.',
    prevention: 'Minum air matang atau kemasan tersegel, cuci tangan pakai sabun sebelum makan/menyiapkan makanan, dan buang bahan pangan yang terendam banjir.'
  },
  {
    id: 'dbd',
    title: 'Demam Berdarah Dengue (DBD)',
    icon: Bug,
    accent: 'border-blue-200 bg-blue-50/70',
    badge: 'bg-blue-100 text-blue-800',
    transmission: 'Nyamuk Aedes aegypti yang berkembang biak di genangan air bersih pascabanjir (wadah bekas, talang, ban, ember).',
    prevention: 'Terapkan 3M Plus (Menguras, Menutup, Mendaur ulang/menyingkirkan barang penampung air), gunakan kelambu atau losion antinyamuk.'
  }
];

export default function PostFloodHealthModal({
  isOpen,
  onClose,
  reports = [],
  userLocation = null,
  onFlyTo
}) {
  const [activePhase, setActivePhase] = useState('setelah');

  const hospitalsWithAccess = useMemo(() => {
    const activeReports = reports.filter((r) => r.status !== 'receded');
    const hospitals = HEALTH_AND_EVAC_FACILITIES.filter((f) => f.type === 'hospital');

    const enriched = hospitals.map((fac) => {
      const nearbyReports = activeReports.filter((rep) => {
        if (rep.latitude == null || rep.longitude == null) return false;
        return haversineKm(fac.lat, fac.lng, rep.latitude, rep.longitude) <= 1.5;
      });
      const distFromUser =
        userLocation?.lat != null && userLocation?.lng != null
          ? haversineKm(userLocation.lat, userLocation.lng, fac.lat, fac.lng)
          : null;

      return {
        ...fac,
        nearbyReportCount: nearbyReports.length,
        distFromUser
      };
    });

    if (userLocation?.lat != null && userLocation?.lng != null) {
      enriched.sort((a, b) => (a.distFromUser ?? 999) - (b.distFromUser ?? 999));
    }
    return enriched;
  }, [reports, userLocation]);

  if (!isOpen) return null;

  const currentPhase = PHASES.find((p) => p.id === activePhase) || PHASES[2];

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="health-modal-title"
    >
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl max-h-[88vh] border border-slate-200 flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 bg-gradient-to-r from-emerald-800 to-teal-700 text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <HeartPulse className="w-5 h-5 text-emerald-200 shrink-0" />
            <div>
              <h2 id="health-modal-title" className="text-sm sm:text-base font-bold">
                Panduan Kesehatan Pascabanjir
              </h2>
              <p className="text-[11px] text-emerald-100">
                Pencegahan penyakit, tanda bahaya, &amp; akses faskes Kota Palembang
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup panduan kesehatan pascabanjir"
            className="p-2 rounded-lg hover:bg-white/15 text-emerald-100 hover:text-white transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto custom-scrollbar space-y-5 text-xs text-slate-700 leading-relaxed">
          {/* Pesan Kemenkes - Tanda Bahaya */}
          <div className="bg-red-50 border border-red-200 rounded-xl p-3.5 flex items-start gap-2.5">
            <ShieldAlert className="w-5 h-5 text-red-700 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold text-red-900">Kapan Harus Segera ke Fasilitas Kesehatan?</p>
              <p className="text-red-900/95 mt-1">
                Segera periksa ke puskesmas atau rumah sakit terdekat bila muncul{' '}
                <strong>demam, nyeri otot (terutama betis), sakit kepala, atau mata merah</strong>{' '}
                setelah terpapar air banjir atau lumpur, atau bila mengalami diare berat, muntah terus-menerus, dan lemas.
              </p>
              <p className="text-[11px] text-red-800/90 mt-1.5">
                Halaman ini hanya berisi informasi edukasi umum—<strong>tidak melakukan diagnosis</strong> dan{' '}
                <strong>tidak mengumpulkan data gejala</strong> Anda.
              </p>
            </div>
          </div>

          {/* Panduan Sebelum, Saat, Setelah Banjir */}
          <section className="space-y-2.5">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900 flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              Langkah Pencegahan Berdasarkan Tahap
            </h3>
            <div className="grid grid-cols-3 gap-1.5 bg-slate-100 p-1 rounded-xl">
              {PHASES.map((phase) => (
                <button
                  key={phase.id}
                  type="button"
                  onClick={() => setActivePhase(phase.id)}
                  className={`py-2 px-2 rounded-lg text-[11px] font-bold transition ${
                    activePhase === phase.id
                      ? 'bg-white text-emerald-800 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {phase.label}
                </button>
              ))}
            </div>
            <ul className="list-disc pl-5 space-y-1.5 bg-slate-50 border border-slate-200 rounded-xl p-3">
              {currentPhase.items.map((item, idx) => (
                <li key={idx}>{item}</li>
              ))}
            </ul>
          </section>

          {/* Info Penyakit Utama Pascabanjir */}
          <section className="space-y-2.5">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900 flex items-center gap-1.5">
              <AlertTriangle className="w-4 h-4 text-amber-600" />
              Waspada 3 Penyakit Utama Pascabanjir
            </h3>
            <div className="space-y-2">
              {DISEASES.map((d) => {
                const Icon = d.icon;
                return (
                  <div key={d.id} className={`rounded-xl border p-3 ${d.accent}`}>
                    <div className="flex items-center gap-2 mb-1">
                      <Icon className="w-4 h-4 text-slate-800 shrink-0" />
                      <span className="font-bold text-slate-900">{d.title}</span>
                    </div>
                    <p className="text-[11px] text-slate-700">
                      <strong>Penularan:</strong> {d.transmission}
                    </p>
                    <p className="text-[11px] text-slate-700 mt-1">
                      <strong>Pencegahan:</strong> {d.prevention}
                    </p>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Faskes Terdekat & Laporan Gangguan Akses */}
          <section className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900 flex items-center gap-1.5">
                <Hospital className="w-4 h-4 text-emerald-600" />
                Faskes Permanen &amp; Info Akses Sekitar
              </h3>
              {userLocation && (
                <span className="text-[10px] text-slate-500">Diurutkan dari lokasi Anda</span>
              )}
            </div>
            <div className="space-y-2">
              {hospitalsWithAccess.map((fac) => {
                const directionsUrl =
                  userLocation?.lat != null && userLocation?.lng != null
                    ? `https://www.google.com/maps/dir/?api=1&origin=${userLocation.lat},${userLocation.lng}&destination=${fac.lat},${fac.lng}&travelmode=driving`
                    : `https://www.google.com/maps/dir/?api=1&destination=${fac.lat},${fac.lng}&travelmode=driving`;

                return (
                  <div
                    key={fac.id}
                    className="rounded-xl border border-slate-200 bg-white p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <p className="font-bold text-slate-900">{fac.name}</p>
                        {fac.distFromUser !== null && (
                          <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-slate-100 text-slate-700">
                            {fac.distFromUser.toFixed(1)} km
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-500">{fac.address} • {fac.info}</p>
                      <div className="pt-0.5">
                        {fac.nearbyReportCount > 0 ? (
                          <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-200">
                            <AlertTriangle className="w-3 h-3 shrink-0" />
                            Ada {fac.nearbyReportCount} laporan genangan dalam radius 1,5 km — cek rute sebelum berangkat
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[10px] font-medium px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 border border-slate-200">
                            Belum ada laporan genangan dalam 1,5 km (tetap cek kondisi jalan)
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {onFlyTo && (
                        <button
                          type="button"
                          onClick={() => {
                            onFlyTo(fac.lat, fac.lng);
                            onClose();
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-[11px] font-semibold transition"
                        >
                          <MapPin className="w-3.5 h-3.5" />
                          <span>Peta</span>
                        </button>
                      )}
                      <a
                        href={directionsUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold transition"
                      >
                        <Navigation className="w-3.5 h-3.5" />
                        <span>Rute</span>
                      </a>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Rujukan & Tanggal Tinjau */}
          <section className="bg-slate-50 border border-slate-200 rounded-xl p-3 text-[11px] text-slate-600 space-y-1">
            <p>
              <strong>Sumber Rujukan:</strong> Kementerian Kesehatan RI —{' '}
              <a
                href="https://www.kemkes.go.id/id/kemenkes-siaga-penanggulangan-leptospirosis-pasca-bencana"
                target="_blank"
                rel="noopener noreferrer"
                className="text-blue-700 font-semibold hover:underline inline-flex items-center gap-1"
              >
                <span>Kemenkes Siaga Penanggulangan Leptospirosis Pasca Bencana</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            </p>
            <p>
              <strong>Tanggal tinjau konten:</strong> 16 Desember 2026.{' '}
              <em>Disarankan ditinjau berkala bersama tenaga kesehatan setempat.</em>
            </p>
          </section>
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-slate-100 bg-slate-50 flex items-center justify-between gap-2 shrink-0">
          <a
            href="tel:112"
            className="text-[11px] font-bold text-red-700 hover:underline"
          >
            Darurat Medis / Evakuasi: Hubungi 112 atau 119
          </a>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition"
          >
            Tutup
          </button>
        </div>
      </div>
    </div>
  );
}
