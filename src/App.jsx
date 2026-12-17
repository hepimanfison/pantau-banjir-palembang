import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import {
  Waves, PanelLeft, X, Shield, ChevronLeft, ChevronRight, Layers,
  ChevronDown, MapPin, ShieldCheck, CloudRain, PlusCircle, Crosshair, Navigation, Car, AlertTriangle, Info, HeartPulse, Bell, WifiOff, Map as MapIcon, Send, Archive, Route, Share2
} from 'lucide-react';
import FloodMap from './components/FloodMap';
import WeatherWidget from './components/WeatherWidget';
import ReportDetailCard from './components/ReportDetailCard';
import OfflineQueueModal from './components/OfflineQueueModal';
import ReportFormModal from './components/ReportFormModal';
import { preloadTurnstile } from './components/TurnstileWidget';
import AdminDashboard from './components/AdminDashboard';
import RainSimulatorPanel from './components/RainSimulatorPanel';
import ProximityRiskCard from './components/ProximityRiskCard';
import LocationSearchBar from './components/LocationSearchBar';
import AboutMethodModal from './components/AboutMethodModal';
import PostFloodHealthModal from './components/PostFloodHealthModal';
import TelegramAlertModal from './components/TelegramAlertModal';
import LiteModeView from './components/LiteModeView';
import ArchiveModal from './components/ArchiveModal';
import RouteCheckModal from './components/RouteCheckModal';
import ShareCardModal from './components/ShareCardModal';
import ErrorBoundary from './components/ErrorBoundary';
import {
  getSavedLiteMode,
  saveLiteMode,
  saveCachedReports,
  loadCachedReports,
  saveCachedWeather,
  loadCachedWeather,
  getOfflineQueue,
  addToOfflineQueue,
  removeFromOfflineQueue,
  formatCacheTimestamp,
  dataUrlToBlob
} from './lib/offlineCache';
import { DataService } from './lib/dataService';
import { isSupabaseConfigured } from './lib/supabase';
import {
  fetchLiveWeatherAndAlerts,
  buildUnavailableWeather,
  getWeatherAlertStatus,
  getWeatherAgeMinutes
} from './lib/weather';
import {
  getSeverityMeta,
  HISTORICAL_HOTSPOTS,
  HOTSPOT_THRESHOLD_META,
  gabungTitik,
  teksSumber,
  evaluateHotspotRisk,
  getHotspotPassability
} from './lib/geo';

export default function App() {
  const [reports, setReports] = useState([]);
  const [riskLayers, setRiskLayers] = useState([]);
  const [votes, setVotes] = useState(() => DataService.getVotes());
  const [weather, setWeather] = useState(() => buildUnavailableWeather());
  const [activeFilter, setActiveFilter] = useState('all');
  const [selectedReportId, setSelectedReportId] = useState(null);
  const [flyTarget, setFlyTarget] = useState(null);
  const [sidebarOpenMobile, setSidebarOpenMobile] = useState(false);
  const [sidebarCollapsedDesktop, setSidebarCollapsedDesktop] = useState(false);
  const [layersCollapsed, setLayersCollapsed] = useState(
    () => typeof window !== 'undefined' && window.innerWidth < 768
  );
  const [basemap, setBasemap] = useState('osm');
  const [layerVisibility, setLayerVisibility] = useState({
    reports: true,
    hotspots: true,
    risk: true,
    facilities: false,
    rivers: false
  });
  const [sidebarTab, setSidebarTab] = useState('hotspots'); // 'hotspots' | 'reports'

  // A1: Mode Terkini (default) vs Mode Simulasi (tidak disimpan saat reload)
  const [isSimMode, setIsSimMode] = useState(false);
  const [simDuration, setSimDuration] = useState(2);
  const [simIntensity, setSimIntensity] = useState(20);
  const [musiHighTide, setMusiHighTide] = useState(false);

  const [reportModalOpen, setReportModalOpen] = useState(false);
  const [aboutModalOpen, setAboutModalOpen] = useState(false);
  const [healthModalOpen, setHealthModalOpen] = useState(false);
  const [telegramModalOpen, setTelegramModalOpen] = useState(false);
  const [archiveModalOpen, setArchiveModalOpen] = useState(false);
  const [routeModalOpen, setRouteModalOpen] = useState(false);
  const [shareModalOpen, setShareModalOpen] = useState(false);
  const [isPickMode, setIsPickMode] = useState(false);
  const [pickPurpose, setPickPurpose] = useState('report'); // 'report' | 'proximity'
  const [pickedCoords, setPickedCoords] = useState(null);
  const [userLocation, setUserLocation] = useState(null);

  const [adminLoggedIn, setAdminLoggedIn] = useState(false);
  const [showAdminDashboard, setShowAdminDashboard] = useState(false);
  const [loginModalOpen, setLoginModalOpen] = useState(false);
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [loginError, setLoginError] = useState('');

  const [toast, setToast] = useState(null);
  // C7: Mode Hemat Data & Offline
  const [liteMode, setLiteMode] = useState(() => getSavedLiteMode());
  const [isOnline, setIsOnline] = useState(() => (typeof navigator !== 'undefined' ? navigator.onLine : true));
  const [usingCachedReports, setUsingCachedReports] = useState(false);
  const [reportsCacheTime, setReportsCacheTime] = useState(() => loadCachedReports()?.savedAt || null);
  const [usingCachedWeather, setUsingCachedWeather] = useState(false);
  const [weatherCacheTime, setWeatherCacheTime] = useState(() => loadCachedWeather()?.savedAt || null);
  const [offlineQueue, setOfflineQueue] = useState(() => getOfflineQueue());
  const [isSyncingQueue, setIsSyncingQueue] = useState(false);
  const [queueModalOpen, setQueueModalOpen] = useState(false);
  const headerRef = useRef(null);
  const [headerBottom, setHeaderBottom] = useState(116);

  useEffect(() => {
    const updateOffset = () => {
      if (!headerRef.current) return;
      const rect = headerRef.current.getBoundingClientRect();
      setHeaderBottom(Math.ceil(rect.bottom) + 10);
    };
    updateOffset();
    let ro;
    if (typeof ResizeObserver !== 'undefined' && headerRef.current) {
      ro = new ResizeObserver(updateOffset);
      ro.observe(headerRef.current);
    }
    window.addEventListener('resize', updateOffset);
    return () => {
      if (ro) ro.disconnect();
      window.removeEventListener('resize', updateOffset);
    };
  }, []);

  // Unduh skrip verifikasi lebih awal supaya form laporan tidak menunggu dari nol
  useEffect(() => {
    if (!isSupabaseConfigured) return undefined;
    const t = setTimeout(preloadTurnstile, 3000);
    return () => clearTimeout(t);
  }, []);

  const showToast = useCallback((message, type = 'info') => {
    setToast({ message, type, id: Date.now() });
    setTimeout(() => setToast((t) => (t && Date.now() - t.id >= 2900 ? null : t)), 3000);
  }, []);

  const loadAll = useCallback(async () => {
    try {
      const [repData, riskData] = await Promise.all([
        DataService.fetchReports(),
        DataService.fetchRiskLayers()
      ]);
      setReports(repData);
      setRiskLayers(riskData);
      saveCachedReports(repData);
      setUsingCachedReports(false);
      setReportsCacheTime(new Date().toISOString());
    } catch (err) {
      const cached = loadCachedReports();
      if (cached && cached.data) {
        setReports(cached.data);
        setUsingCachedReports(true);
        setReportsCacheTime(cached.savedAt);
        showToast(`Offline/gagal memuat. Menampilkan data tersimpan (${formatCacheTimestamp(cached.savedAt)}).`, 'warning');
      } else {
        showToast(`Gagal memuat data: ${err.message}`, 'error');
      }
    }
  }, [showToast]);

  const loadWeather = useCallback(async () => {
    const data = await fetchLiveWeatherAndAlerts();
    if (data.source === 'live') {
      setWeather(data);
      saveCachedWeather(data);
      setUsingCachedWeather(false);
      setWeatherCacheTime(new Date().toISOString());
    } else {
      const cached = loadCachedWeather();
      if (cached && cached.data) {
        setWeather(cached.data);
        setUsingCachedWeather(true);
        setWeatherCacheTime(cached.savedAt);
      } else {
        setWeather(data);
      }
    }
  }, []);

  // Unggah foto (jika ada) lalu kirim laporan. Token Turnstile sekali pakai: kalau ada foto,
  // token habis saat unggah dan laporan memakai tiket dari server.
  const submitToServer = useCallback(async (fields, photoBlob, turnstileToken) => {
    let photo = null;
    if (isSupabaseConfigured && photoBlob) {
      photo = await DataService.uploadPhoto(photoBlob, turnstileToken);
    }
    return DataService.createReport(
      {
        location_name: fields.location_name,
        latitude: fields.latitude,
        longitude: fields.longitude,
        severity: fields.severity,
        water_depth_cm: fields.water_depth_cm,
        depth_category: fields.depth_category || 'tidak_tahu',
        description: fields.description,
        photo_url: isSupabaseConfigured ? '' : fields.photoDataUrl || '',
        photo_file_name: photo?.fileName || '',
        report_ticket: photo?.reportTicket || '',
        turnstile_token: photo ? '' : turnstileToken
      }
    );
  }, []);

  const sendQueuedReport = useCallback(async (item, turnstileToken = '') => {
    setIsSyncingQueue(true);
    try {
      await submitToServer(item, item.photoDataUrl ? dataUrlToBlob(item.photoDataUrl) : null, turnstileToken);
      const remaining = removeFromOfflineQueue(item.localId);
      setOfflineQueue(remaining);
      if (!remaining.length) setQueueModalOpen(false);
      showToast('Laporan tersimpan berhasil dikirim!', 'success');
      loadAll();
    } finally {
      setIsSyncingQueue(false);
    }
  }, [submitToServer, loadAll, showToast]);

  const toggleLiteMode = useCallback(() => {
    setLiteMode((prev) => {
      const next = !prev;
      saveLiteMode(next);
      if (next) setIsSimMode(false);
      showToast(
        next ? 'Mode Hemat Data aktif (tanpa memuat tile peta).' : 'Kembali ke tampilan peta interaktif.',
        'info'
      );
      return next;
    });
  }, [showToast]);

  useEffect(() => {
    loadAll();
    loadWeather();
    const unsub = DataService.subscribeRealtime(() => {
      loadAll();
    });
    return () => unsub();
  }, [loadAll, loadWeather]);

  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      showToast('Koneksi internet kembali aktif. Memperbarui data...', 'success');
      loadAll();
      loadWeather();
      if (getOfflineQueue().length > 0) setQueueModalOpen(true);
    };
    const handleOffline = () => {
      setIsOnline(false);
      showToast('Anda sedang offline. Data terakhir tetap dapat dilihat.', 'warning');
    };
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [loadAll, loadWeather, showToast]);

  const filteredReports = useMemo(() => {
    const sorted = [...reports].sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
    if (activeFilter === 'all') return sorted;
    if (activeFilter === 'receded') return sorted.filter((r) => r.status === 'receded');
    return sorted.filter((r) => r.status === 'active' && r.severity === activeFilter);
  }, [reports, activeFilter]);

  // Titik dari berita ditambahkan ke daftar bawaan; kalau gagal dimuat, 26 titik awal tetap tampil
  const [versiTitik, setVersiTitik] = useState(0);
  useEffect(() => {
    let batal = false;
    DataService.fetchTitikDinamis()
      .then((baris) => {
        if (batal || !baris.length) return;
        gabungTitik(baris);
        setVersiTitik((v) => v + 1);
      })
      .catch(() => {});
    return () => { batal = true; };
  }, []);

  const weatherAgeMinutes = useMemo(() => getWeatherAgeMinutes(weather), [weather]);
  const hotspotEvaluations = useMemo(() => {
    return HISTORICAL_HOTSPOTS.map((hs) => {
      const evalRes = isSimMode
        ? evaluateHotspotRisk(hs, simDuration, simIntensity, musiHighTide)
        : evaluateHotspotRisk(hs, null, null, false, weatherAgeMinutes, weather.potensiHujan);
      const passability = getHotspotPassability(hs.estDepthCm, evalRes.level);
      return { ...hs, eval: evalRes, passability };
    }).sort((a, b) => {
      const rank = { flood: 0, watch: 1, safe: 2, unavailable: 3 };
      return (rank[a.eval.level] ?? 9) - (rank[b.eval.level] ?? 9);
    });
  // versiTitik menandai isi HISTORICAL_HOTSPOTS berubah
  }, [versiTitik, isSimMode, simDuration, simIntensity, musiHighTide, weatherAgeMinutes, weather.potensiHujan]);

  const hotspotSummary = useMemo(() => ({
    flood: hotspotEvaluations.filter((h) => h.eval.level === 'flood').length,
    watch: hotspotEvaluations.filter((h) => h.eval.level === 'watch').length,
    safe: hotspotEvaluations.filter((h) => h.eval.level === 'safe').length
  }), [hotspotEvaluations]);

  const selectedReport = useMemo(
    () => reports.find((r) => r.id === selectedReportId) || null,
    [reports, selectedReportId]
  );

  const activeCount = useMemo(() => reports.filter((r) => r.status === 'active').length, [reports]);
  const verifiedCount = useMemo(() => reports.filter((r) => r.is_verified).length, [reports]);
  const weatherAlert = getWeatherAlertStatus(weather.todayMm, weather.source);

  const handleSelectReport = useCallback((id, shouldFly = true) => {
    setSelectedReportId(id);
    setSidebarOpenMobile(false);
    if (shouldFly) {
      const rep = reports.find((r) => r.id === id);
      if (rep) setFlyTarget({ lat: rep.latitude, lng: rep.longitude, zoom: 15, ts: Date.now() });
    }
  }, [reports]);

  const handleVote = async (voteType, turnstileToken = '') => {
    if (!selectedReport) return;
    const prevVote = votes[selectedReport.id] || null;
    if (prevVote === voteType) {
      showToast('Pilihan Anda sudah tercatat untuk laporan ini.', 'info');
      return;
    }
    try {
      const { updated, autoReceded } = await DataService.voteReport(selectedReport, voteType, prevVote, turnstileToken);
      const nextVotes = { ...votes, [selectedReport.id]: voteType };
      setVotes(nextVotes);
      DataService.saveVotes(nextVotes);
      setReports((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
      showToast(
        autoReceded
          ? 'Status lokasi otomatis berubah menjadi Sudah Surut!'
          : 'Terima kasih! Validasi warga berhasil disimpan.',
        'success'
      );
    } catch (err) {
      showToast(`Gagal menyimpan suara: ${err.message}`, 'error');
    }
  };

  const handleSubmitReport = async (form) => {
    const queueLocally = () => {
      const { queue } = addToOfflineQueue(form);
      setOfflineQueue(queue);
      setSidebarTab('reports');
      showToast(
        'Sedang offline. Laporan disimpan di antrean ("Belum terkirim") dan bisa dikirim saat online.',
        'warning'
      );
    };

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      queueLocally();
      return;
    }

    try {
      const created = await submitToServer(form, form.photoBlob, form.turnstileToken || '');
      setReports((prev) => {
        const next = [created, ...prev];
        saveCachedReports(next);
        return next;
      });
      setActiveFilter('all');
      setSelectedReportId(created.id);
      setFlyTarget({ lat: created.latitude, lng: created.longitude, zoom: 15, ts: Date.now() });
      showToast(
        form.photoBlob
          ? 'Laporan terkirim! Foto tampil setelah ditinjau pengelola.'
          : 'Laporan banjir berhasil dikirim!',
        'success'
      );
    } catch (err) {
      const isNetworkErr =
        (typeof navigator !== 'undefined' && !navigator.onLine) ||
        err instanceof TypeError ||
        /failed to fetch|network|load failed/i.test(err?.message || '');
      if (isNetworkErr) {
        queueLocally();
        return;
      }
      showToast(`Gagal mengirim laporan: ${err.message}`, 'error');
      throw err;
    }
  };

  // Satu jalur untuk semua tindakan pengelola. Mode lokal tanpa Supabase mengubah data di browser.
  const runModeration = async (id, action, localPatch, severity = '') => {
    try {
      let updated = null;
      if (isSupabaseConfigured) {
        updated = (await DataService.moderateReport(id, action, severity)).data;
      } else if (action === 'delete') {
        await DataService.deleteReport(id);
      } else {
        updated = await DataService.updateReport(id, localPatch);
      }
      if (action === 'delete' || action === 'hide') {
        setReports((prev) => prev.filter((r) => r.id !== id));
        setSelectedReportId((sel) => (sel === id ? null : sel));
      } else if (action === 'unhide') {
        loadAll();
      } else if (updated) {
        setReports((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
      }
      return true;
    } catch (err) {
      showToast(err?.message || 'Tindakan pengelola gagal.', 'error');
      return false;
    }
  };

  const handleAdminLogin = async (e) => {
    e.preventDefault();
    setLoginError('');
    try {
      await DataService.signInAdmin(loginEmail, loginPassword);
      setAdminLoggedIn(true);
      setLoginModalOpen(false);
      setShowAdminDashboard(true);
      setLoginPassword('');
      showToast('Berhasil masuk sebagai pengelola.', 'success');
    } catch (err) {
      setLoginError(err.message);
    }
  };

  const handleCheckMyLocation = () => {
    if (!navigator.geolocation) {
      setPickPurpose('proximity');
      setIsPickMode(true);
      showToast('Browser tidak mendukung GPS. Klik titik di peta Palembang untuk cek radius banjir.', 'warning');
      return;
    }
    showToast('Mengambil posisi GPS Anda...', 'info');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        setSelectedReportId(null);
        setUserLocation({ lat, lng, isSimulated: false });
        setFlyTarget({ lat, lng, zoom: 14, ts: Date.now() });
        showToast('Lokasi ditemukan! Menampilkan radar radius 2 km.', 'success');
      },
      () => {
        setPickPurpose('proximity');
        setIsPickMode(true);
        showToast('Izin GPS dibatasi. Klik di mana saja pada peta Palembang untuk cek radius 2 km.', 'warning');
      },
      { timeout: 6000 }
    );
  };

  const handleSelectDestination = (dest) => {
    setSelectedReportId(null);
    setSidebarOpenMobile(false);
    setUserLocation({
      lat: dest.lat,
      lng: dest.lng,
      isSimulated: true,
      label: dest.name
    });
    setFlyTarget({ lat: dest.lat, lng: dest.lng, zoom: 14, ts: Date.now() });
    showToast(`Mengecek radar radius 2 km di sekitar ${dest.name}.`, 'success');
  };

  const handleSyncForecastToSimulator = () => {
    if (weather.source !== 'live') {
      showToast('Data prakiraan cuaca tidak tersedia.', 'warning');
      return;
    }
    const rawForecast = weather.hourlyForecastMm?.[0] ?? weather.currentMm ?? 0;
    // Pastikan nilai 0 tetap 0 (jangan diubah ke 10)
    const snapped = Math.max(0, Math.min(50, Math.round(rawForecast / 5) * 5));
    setSimIntensity(snapped);
    setSimDuration(1);
    showToast(`Disinkronkan dengan prakiraan cuaca 1 jam (${rawForecast} mm).`, 'info');
  };

  return (
    <div className="relative w-full h-screen overflow-hidden">
      {liteMode ? (
        <LiteModeView
          headerBottom={headerBottom}
          isOnline={isOnline}
          usingCachedReports={usingCachedReports}
          reportsCacheTime={reportsCacheTime}
          usingCachedWeather={usingCachedWeather}
          weatherCacheTime={weatherCacheTime}
          weather={weather}
          weatherAlert={weatherAlert}
          reports={reports}
          filteredReports={filteredReports}
          activeFilter={activeFilter}
          onChangeFilter={setActiveFilter}
          offlineQueue={offlineQueue}
          isSyncingQueue={isSyncingQueue}
          onSyncQueue={() => setQueueModalOpen(true)}
          onRemoveQueued={(localId) => setOfflineQueue(removeFromOfflineQueue(localId))}
          hotspotEvaluations={hotspotEvaluations}
          onRefresh={() => { loadAll(); loadWeather(); showToast('Memperbarui data...', 'info'); }}
          onOpenReportModal={() => setReportModalOpen(true)}
          onExitLiteMode={toggleLiteMode}
          onSelectReport={handleSelectReport}
        />
      ) : (
        <FloodMap
          reports={filteredReports}
          riskLayers={riskLayers}
          versiTitik={versiTitik}
          layerVisibility={layerVisibility}
          basemap={basemap}
          selectedReportId={selectedReportId}
          flyTarget={flyTarget}
          isPickMode={isPickMode}
          userLocation={userLocation}
          isSimMode={isSimMode}
          simDuration={simDuration}
          simIntensity={simIntensity}
          musiHighTide={musiHighTide}
          nilaiHujan={weather.potensiHujan}
          weatherAgeMinutes={weatherAgeMinutes}
          onOpenAbout={() => setAboutModalOpen(true)}
          onSelectReport={handleSelectReport}
          onMapPick={(lat, lng) => {
            setIsPickMode(false);
            if (pickPurpose === 'proximity') {
              setUserLocation({ lat, lng, isSimulated: true });
              setFlyTarget({ lat, lng, zoom: 14, ts: Date.now() });
              showToast('Menampilkan radar radius 2 km sekitar titik pilihan.', 'success');
            } else {
              setPickedCoords({ lat, lng });
              setReportModalOpen(true);
              showToast(`Titik dipilih: ${lat}, ${lng}`, 'success');
            }
          }}
        />
      )}

      {/* A1: Persistent Simulation Mode Banner */}
      {isSimMode && (
        <div style={{ top: `${headerBottom}px` }} className="fixed left-1/2 -translate-x-1/2 z-40 w-[calc(100vw-24px)] max-w-xl bg-amber-400 text-slate-950 border-2 border-amber-600 px-3.5 py-2 rounded-xl shadow-xl flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <AlertTriangle className="w-4 h-4 shrink-0 text-slate-900" />
            <p className="text-[11px] sm:text-xs font-bold leading-snug">
              MODE SIMULASI. Ini contoh skenario, bukan kondisi banjir saat ini.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setIsSimMode(false)}
            className="shrink-0 min-h-[44px] sm:min-h-[32px] px-3 py-2 sm:py-1 rounded-lg bg-slate-900 text-white text-[10px] sm:text-[11px] font-bold hover:bg-slate-800 transition"
          >
            Kembali ke kondisi terkini
          </button>
        </div>
      )}

      {/* C7: Offline / Cache / Queue Status Banner (Map Mode) */}
      {!liteMode && !isSimMode && (!isOnline || usingCachedReports || offlineQueue.length > 0) && (
        <div
          style={{ top: `${headerBottom}px` }}
          className="fixed left-1/2 -translate-x-1/2 z-40 w-[calc(100vw-24px)] max-w-xl bg-amber-50 text-amber-950 border border-amber-300 px-3.5 py-2 rounded-xl shadow-lg flex flex-wrap items-center justify-between gap-2"
        >
          <div className="flex items-center gap-2 min-w-0">
            <WifiOff className="w-4 h-4 shrink-0 text-amber-700" />
            <p className="text-[11px] font-semibold leading-snug">
              {!isOnline
                ? `Sedang offline • Data tersimpan: ${formatCacheTimestamp(reportsCacheTime)}`
                : offlineQueue.length > 0
                  ? `${offlineQueue.length} laporan menunggu dikirim (Belum terkirim)`
                  : `Menampilkan data tersimpan: ${formatCacheTimestamp(reportsCacheTime)}`}
            </p>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {isOnline && offlineQueue.length > 0 && (
              <button
                type="button"
                onClick={() => setQueueModalOpen(true)}
                disabled={isSyncingQueue}
                className="min-h-[44px] sm:min-h-[32px] px-3 py-2 sm:py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-[10px] font-bold transition inline-flex items-center gap-1"
              >
                <Send className="w-3 h-3" />
                {isSyncingQueue ? 'Mengirim...' : 'Kirim Antrean'}
              </button>
            )}
            <button
              type="button"
              onClick={toggleLiteMode}
              className="min-h-[44px] sm:min-h-[32px] px-3 py-2 sm:py-1 rounded-lg bg-slate-900 text-white text-[10px] font-bold hover:bg-slate-800 transition"
            >
              Mode Hemat Data
            </button>
          </div>
        </div>
      )}

      {/* Map Pick Mode Banner */}
      {isPickMode && (
        <div style={{ top: `${headerBottom}px` }} className="fixed left-1/2 -translate-x-1/2 z-50 w-max max-w-[calc(100vw-1.5rem)] bg-blue-600 text-white px-4 py-2.5 rounded-full shadow-xl flex items-center gap-3">
          <Crosshair className="w-4 h-4 animate-pulse" />
          <span className="text-xs sm:text-sm font-medium">
            {pickPurpose === 'proximity' ? 'Klik titik di peta untuk cek radius 2 km' : 'Klik lokasi banjir di peta'}
          </span>
          <button
            type="button"
            onClick={() => {
              setIsPickMode(false);
              if (pickPurpose === 'report') setReportModalOpen(true);
            }}
            className="min-h-[44px] min-w-[44px] sm:min-h-[32px] bg-white/20 px-3 py-1 rounded-full text-xs font-bold"
          >
            Batal
          </button>
        </div>
      )}

      {/* Floating Header */}
      <header ref={headerRef} className="fixed top-3 left-3 right-3 z-30 pointer-events-none">
        <div className="pointer-events-auto bg-white/95 backdrop-blur-md border border-slate-200/80 shadow-lg rounded-2xl px-3 py-2 sm:px-3.5 sm:py-2.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setSidebarOpenMobile((o) => !o)}
              aria-label="Buka atau tutup daftar lokasi"
              className="lg:hidden min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl bg-slate-100 text-slate-700"
            >
              <PanelLeft className="w-4 h-4" />
            </button>
            <img
              src="/logo-jingokbanyu-icon.png"
              alt="Logo JingokBanyu"
              className="w-9 h-9 sm:w-10 sm:h-10 object-contain shrink-0"
            />
            <div>
              <h1 className="text-sm sm:text-base font-extrabold leading-tight tracking-tight">
                <span className="text-slate-900">Jingok</span>
                <span className="text-sky-500">Banyu</span>
                <span className="hidden sm:inline text-slate-500 font-semibold text-xs ml-1.5">— Pantau Banjir Palembang</span>
              </h1>
              <p className="text-[10px] sm:text-[11px] text-slate-500">
                Proyek warga independen • Bukan kanal resmi Pemkot/BPBD/BMKG
              </p>
            </div>
          </div>

          <LocationSearchBar
            onSelectDestination={handleSelectDestination}
            onPickOnMap={() => {
              setPickPurpose('proximity');
              setIsPickMode(true);
            }}
            onToast={showToast}
          />

          <div className="hidden xl:flex items-center gap-1 overflow-x-auto py-0.5">
            {[
              { id: 'all', label: 'Semua', tip: 'Tampilkan semua laporan warga yang masih berlaku' },
              { id: 'high', label: 'Tinggi', dot: 'bg-red-500', tip: 'Laporan Tinggi: genangan sepaha atau lebih (~70 cm+)' },
              { id: 'medium', label: 'Sedang', dot: 'bg-orange-500', tip: 'Laporan Sedang: sebetis (~30 cm), selutut (~50 cm), atau kedalaman belum diketahui' },
              { id: 'low', label: 'Rendah', dot: 'bg-amber-400', tip: 'Laporan Rendah: genangan semata kaki (~10 cm)' },
              { id: 'receded', label: 'Sudah Surut', dot: 'bg-slate-400', tip: 'Sudah Surut: dikonfirmasi surut oleh ≥ 2 warga atau ditinjau pengelola' }
            ].map((f) => (
              <button
                key={f.id}
                type="button"
                title={f.tip}
                onClick={() => setActiveFilter(f.id)}
                className={`px-2.5 py-1.5 rounded-lg text-xs whitespace-nowrap flex items-center gap-1 transition ${
                  activeFilter === f.id ? 'bg-slate-900 text-white font-semibold' : 'bg-slate-100 text-slate-700 hover:bg-slate-200 font-medium'
                }`}
              >
                {f.dot && <span className={`w-2 h-2 rounded-full ${f.dot}`} />}
                {f.label}
              </button>
            ))}
          </div>

          <div className="hidden md:flex items-center gap-2">
            <div className="flex items-center gap-1.5 bg-red-50 border border-red-100 px-2.5 py-1.5 rounded-xl">
              <MapPin className="w-3.5 h-3.5 text-red-600" />
              <span className="text-[11px] text-slate-500">Aktif</span>
              <span className="text-xs font-bold text-red-700">{activeCount}</span>
            </div>
            <div className="flex items-center gap-1.5 bg-emerald-50 border border-emerald-100 px-2.5 py-1.5 rounded-xl">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
              <span className="text-[11px] text-slate-500">Ditinjau</span>
              <span className="text-xs font-bold text-emerald-700">{verifiedCount}</span>
            </div>
            <div
              title="Prakiraan total hujan harian dari Open-Meteo (bukan cuaca real-time saat ini). Lihat panel Cuaca Palembang di kanan atas untuk detail jam."
              className={`flex items-center gap-1.5 border px-2.5 py-1.5 rounded-xl ${weatherAlert.headerBox}`}
            >
              <CloudRain className="w-3.5 h-3.5 text-blue-600" />
              <span className={`text-xs font-bold ${weatherAlert.headerText}`}>{weatherAlert.shortLabel}</span>
            </div>
          </div>
          <div className="flex items-center gap-1.5 overflow-x-auto max-w-full py-0.5">
            <button
              type="button"
              onClick={toggleLiteMode}
              title={liteMode ? 'Kembali ke tampilan peta interaktif' : 'Mode Hemat Data: tampilan daftar tanpa memuat tile peta untuk sinyal lemah'}
              aria-label={liteMode ? 'Buka Tampilan Peta' : 'Aktifkan Mode Hemat Data'}
              className={`min-h-[44px] sm:min-h-[36px] flex items-center gap-1.5 px-2.5 py-2 sm:py-1.5 rounded-xl border text-[11px] sm:text-xs font-semibold transition shrink-0 ${
                liteMode
                  ? 'bg-blue-600 hover:bg-blue-700 border-blue-700 text-white'
                  : 'bg-amber-50 hover:bg-amber-100 border-amber-200 text-amber-900'
              }`}
            >
              {liteMode ? <MapIcon className="w-3.5 h-3.5 shrink-0" /> : <WifiOff className="w-3.5 h-3.5 text-amber-700 shrink-0" />}
              <span>{liteMode ? 'Peta' : 'Hemat'}<span className="hidden sm:inline">{liteMode ? '' : ' Data'}</span></span>
            </button>
            <button
              type="button"
              onClick={() => setRouteModalOpen(true)}
              aria-label="Cek Koridor Rute Asal ke Tujuan"
              className="min-h-[44px] sm:min-h-[36px] flex items-center gap-1.5 px-2.5 py-2 sm:py-1.5 rounded-xl bg-blue-50 hover:bg-blue-100 border border-blue-200 text-blue-800 text-[11px] sm:text-xs font-semibold transition shrink-0"
            >
              <Route className="w-3.5 h-3.5 text-blue-600 shrink-0" />
              <span>Rute</span>
            </button>
            <button
              type="button"
              onClick={() => setShareModalOpen(true)}
              aria-label="Buat Kartu Ringkasan Siap Share ke WA"
              className="min-h-[44px] sm:min-h-[36px] flex items-center gap-1.5 px-2.5 py-2 sm:py-1.5 rounded-xl bg-teal-50 hover:bg-teal-100 border border-teal-200 text-teal-800 text-[11px] sm:text-xs font-semibold transition shrink-0"
            >
              <Share2 className="w-3.5 h-3.5 text-teal-600 shrink-0" />
              <span>Share</span>
            </button>
            <button
              type="button"
              onClick={() => setTelegramModalOpen(true)}
              aria-label="Notifikasi Banjir via Telegram"
              className="min-h-[44px] sm:min-h-[36px] flex items-center gap-1.5 px-2.5 py-2 sm:py-1.5 rounded-xl bg-sky-50 hover:bg-sky-100 border border-sky-200 text-sky-800 text-[11px] sm:text-xs font-semibold transition shrink-0"
            >
              <Bell className="w-3.5 h-3.5 text-sky-600 shrink-0" />
              <span>Notif<span className="hidden sm:inline">ikasi</span></span>
            </button>
            <button
              type="button"
              onClick={() => setHealthModalOpen(true)}
              aria-label="Panduan Kesehatan Pascabanjir"
              className="min-h-[44px] sm:min-h-[36px] flex items-center gap-1.5 px-2.5 py-2 sm:py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-800 text-[11px] sm:text-xs font-semibold transition shrink-0"
            >
              <HeartPulse className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
              <span>Kesehatan</span>
            </button>
            <button
              type="button"
              onClick={() => setArchiveModalOpen(true)}
              aria-label="Arsip Kejadian dan CSV Terbuka"
              className="min-h-[44px] sm:min-h-[36px] flex items-center gap-1.5 px-2.5 py-2 sm:py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-800 text-[11px] sm:text-xs font-semibold transition shrink-0"
            >
              <Archive className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
              <span>Arsip</span>
            </button>
            <button
              type="button"
              onClick={() => setAboutModalOpen(true)}
              aria-label="Tentang dan Metode"
              className="min-h-[44px] sm:min-h-[36px] flex items-center gap-1.5 px-2.5 py-2 sm:py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] sm:text-xs font-semibold transition shrink-0"
            >
              <Info className="w-3.5 h-3.5 text-blue-600 shrink-0" />
              <span>Tentang<span className="hidden sm:inline"> &amp; Metode</span></span>
            </button>
          </div>
        </div>
      </header>

      {/* Collapsible Left Sidebar & Map Overlays (Map Mode only) */}
      {!liteMode && (
      <>
      <aside
        style={{ top: `${headerBottom}px` }}
        className={`fixed left-3 bottom-[84px] lg:bottom-[232px] w-[320px] max-w-[calc(100vw-24px)] z-30 lg:z-20 transition-transform duration-300 flex flex-col ${
          sidebarOpenMobile ? 'translate-x-0' : '-translate-x-[350px]'
        } ${sidebarCollapsedDesktop ? 'lg:-translate-x-[332px]' : 'lg:translate-x-0'}`}
      >
        <div className="relative h-full bg-white/95 backdrop-blur-md border border-slate-200/80 shadow-xl rounded-2xl flex flex-col overflow-hidden">
          <div className="px-3 pt-3 pb-2 border-b border-slate-100 bg-slate-50/70 space-y-2">
            <div className="flex items-center justify-between">
              <div className="grid grid-cols-2 gap-1 bg-slate-200/70 p-1 rounded-xl w-full mr-1">
                <button
                  type="button"
                  onClick={() => setSidebarTab('hotspots')}
                  className={`min-h-[44px] py-2 px-2 rounded-lg text-[11px] font-bold transition ${
                    sidebarTab === 'hotspots' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {HISTORICAL_HOTSPOTS.length} Titik Rawan
                </button>
                <button
                  type="button"
                  onClick={() => setSidebarTab('reports')}
                  className={`min-h-[44px] py-2 px-2 rounded-lg text-[11px] font-bold transition ${
                    sidebarTab === 'reports' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Laporan Warga ({reports.length})
                </button>
              </div>
              <button type="button" onClick={() => setSidebarOpenMobile(false)} aria-label="Tutup panel kiri" className="lg:hidden min-w-[44px] min-h-[44px] flex items-center justify-center p-1.5 rounded-lg text-slate-500">
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto custom-scrollbar p-2.5 space-y-2">
            {sidebarTab === 'hotspots' ? (
              <>
                <div className="p-2 rounded-xl bg-slate-50 border border-slate-200 text-[10px] text-slate-600 leading-snug">
                  <strong>Sumber:</strong> {HOTSPOT_THRESHOLD_META.sumber_titik}. Koordinat jalan: © OpenStreetMap.
                  {hotspotEvaluations[0] && <span className="block mt-1"><strong>Status sekarang:</strong> {hotspotEvaluations[0].eval.keterangan}.</span>}
                </div>
                {hotspotEvaluations.map((hs) => (
                <button
                  key={hs.id}
                  type="button"
                  onClick={() => {
                    setFlyTarget({ lat: hs.lat, lng: hs.lng, zoom: 15, ts: Date.now() });
                    setSidebarOpenMobile(false);
                  }}
                  className="w-full text-left p-3 rounded-xl border border-slate-200/80 bg-white hover:bg-slate-50 transition"
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-xs font-bold text-slate-900 leading-snug">{hs.name}</span>
                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0 ${hs.eval.bgClass}`}>
                      {hs.eval.label}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 line-clamp-2 mt-1">{hs.cause}</p>
                  <div className="flex items-center justify-between gap-1 text-[10px] mt-2 pt-1.5 border-t border-slate-100">
                    <span className={`px-1.5 py-0.5 rounded border font-semibold inline-flex items-center gap-1 ${hs.passability.badgeClass}`}>
                      <Car className="w-2.5 h-2.5" />
                      {hs.passability.shortLabel}
                    </span>
                    <span className="text-slate-400">{hs.sitajirCctv ? 'Ada CCTV' : ''}</span>
                  </div>
                  <p className="text-[10px] text-slate-500 mt-1">{teksSumber(hs)}</p>
                </button>
                ))}
              </>
            ) : (filteredReports.length === 0 && offlineQueue.length === 0) ? (
              <div className="text-center py-10 px-4">
                <p className="text-xs font-semibold text-slate-700">
                  Belum ada laporan. Ini tidak berarti tidak ada banjir.
                </p>
                <p className="text-[11px] text-slate-400 mt-1">Klik "Lapor Banjir" untuk melaporkan genangan di sekitar Anda.</p>
              </div>
            ) : (
              <>
              {offlineQueue.map((item) => (
                <div key={item.localId} className="w-full text-left p-3 rounded-xl border border-amber-300 bg-amber-50/90 space-y-1">
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-xs font-bold text-slate-900 truncate">{item.location_name}</span>
                    <span className="text-[9px] font-bold px-2 py-0.5 rounded-full bg-amber-200 text-amber-950 shrink-0">
                      Belum terkirim
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-600 line-clamp-2">{item.description || 'Menunggu koneksi untuk dikirim.'}</p>
                </div>
              ))}
              {filteredReports.map((rep) => {
                const meta = getSeverityMeta(rep.severity, rep.status);
                const selected = rep.id === selectedReportId;
                return (
                  <button
                    key={rep.id}
                    type="button"
                    onClick={() => handleSelectReport(rep.id, true)}
                    className={`w-full text-left p-3 rounded-xl border transition ${
                      selected ? 'border-blue-500 bg-blue-50/50 ring-1 ring-blue-500/30' : 'border-slate-200/80 bg-white hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${meta.dotClass}`} />
                        <span className="text-xs font-bold text-slate-900 truncate">{rep.location_name}</span>
                      </div>
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0 ${meta.badgeClass}`}>{rep.water_depth_cm} cm</span>
                    </div>
                    <p className="text-[11px] text-slate-500 line-clamp-2 mt-1.5">{rep.description}</p>
                  </button>
                );
              })}
              </>
            )}
          </div>

          <div className="p-3 border-t border-slate-100 bg-slate-50/90">
            <button
              type="button"
              onClick={() => (adminLoggedIn ? setShowAdminDashboard(true) : setLoginModalOpen(true))}
              className="w-full min-h-[44px] flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold"
            >
              <Shield className="w-4 h-4" />
              <span>{adminLoggedIn ? 'Buka Panel Pengelola' : 'Masuk Pengelola'}</span>
            </button>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setSidebarCollapsedDesktop((c) => !c)}
          aria-label={sidebarCollapsedDesktop ? 'Tampilkan panel kiri' : 'Sembunyikan panel kiri'}
          className="hidden lg:flex items-center justify-center absolute -right-7 top-6 w-7 h-12 bg-white/95 border border-l-0 border-slate-200 rounded-r-xl shadow-md text-slate-600"
        >
          {sidebarCollapsedDesktop ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
        </button>
      </aside>

      {/* Layer Control (Bottom Left) */}
      <section className="fixed bottom-3 left-3 z-20 hidden sm:block w-[290px] bg-white/95 backdrop-blur-md border border-slate-200/80 shadow-lg rounded-2xl overflow-hidden">
        <button type="button" onClick={() => setLayersCollapsed((c) => !c)} className="w-full px-3.5 py-2.5 flex items-center justify-between bg-slate-50/80 text-xs font-bold text-slate-800">
          <span className="flex items-center gap-2"><Layers className="w-4 h-4 text-blue-600" />Kontrol Layer Peta</span>
          <ChevronDown className={`w-4 h-4 text-slate-500 transition-transform ${layersCollapsed ? 'rotate-180' : ''}`} />
        </button>
        {!layersCollapsed && (
          <div className="px-3.5 py-2.5 space-y-2 border-t border-slate-100 text-xs">
            {[
              { key: 'reports', label: 'Titik Laporan Banjir Warga', dot: 'bg-red-500 rounded-full' },
              { key: 'hotspots', label: `${HISTORICAL_HOTSPOTS.length} Titik Rawan Banjir`, dot: 'bg-amber-400 rounded-full' },
              ...(riskLayers.length ? [{ key: 'risk', label: 'Layer Risiko dari Pengelola', dot: 'bg-orange-400 rounded-sm' }] : []),
              { key: 'facilities', label: 'Faskes & Posko Evakuasi', dot: 'bg-emerald-600 rounded-sm' },
              { key: 'rivers', label: 'Jaringan Sungai & Kanal', dot: 'bg-sky-500 h-1 rounded-full' }
            ].map((item) => (
              <label key={item.key} className="flex items-center justify-between cursor-pointer gap-2">
                <span className="flex items-center gap-2 text-slate-700 font-medium">
                  <span className={`w-2.5 h-2.5 shrink-0 ${item.dot}`} />
                  {item.label}
                </span>
                <input
                  type="checkbox"
                  checked={layerVisibility[item.key]}
                  onChange={(e) => setLayerVisibility((prev) => ({ ...prev, [item.key]: e.target.checked }))}
                  className="w-4 h-4 accent-blue-600"
                />
              </label>
            ))}
            <div className="pt-1.5 border-t border-slate-100 flex items-center justify-between">
              <span className="text-[11px] text-slate-500">Peta Dasar:</span>
              <div className="flex gap-1">
                {[
                  { id: 'osm', label: 'OSM' },
                  { id: 'topo', label: 'Topo' },
                  { id: 'satellite', label: 'Satelit' }
                ].map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => setBasemap(b.id)}
                    className={`px-2 py-1 rounded-md text-[10px] font-semibold ${basemap === b.id ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-600'}`}
                  >
                    {b.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
      </section>

      {!isPickMode && <WeatherWidget weather={weather} topOffset={headerBottom} onRefresh={() => { loadWeather(); showToast('Data cuaca diperbarui.', 'info'); }} />}

      {!selectedReport && !userLocation && (
        <RainSimulatorPanel
          isSimMode={isSimMode}
          durationHours={simDuration}
          intensityMm={simIntensity}
          musiHighTide={musiHighTide}
          summary={hotspotSummary}
          onEnterSimMode={() => setIsSimMode(true)}
          onExitSimMode={() => setIsSimMode(false)}
          onChangeDuration={setSimDuration}
          onChangeIntensity={setSimIntensity}
          onToggleTide={setMusiHighTide}
          onSyncLiveWeather={handleSyncForecastToSimulator}
        />
      )}

      {(selectedReport || userLocation) && (
        <div className="hidden sm:block">
          <RainSimulatorPanel
            isSimMode={isSimMode}
            durationHours={simDuration}
            intensityMm={simIntensity}
            musiHighTide={musiHighTide}
            summary={hotspotSummary}
            onEnterSimMode={() => setIsSimMode(true)}
            onExitSimMode={() => setIsSimMode(false)}
            onChangeDuration={setSimDuration}
            onChangeIntensity={setSimIntensity}
            onToggleTide={setMusiHighTide}
            onSyncLiveWeather={handleSyncForecastToSimulator}
          />
        </div>
      )}

      </>
      )}

      <OfflineQueueModal
        isOpen={queueModalOpen}
        queue={offlineQueue}
        isOnline={isOnline}
        requireVerification={isSupabaseConfigured}
        onSendItem={sendQueuedReport}
        onRemoveItem={(localId) => setOfflineQueue(removeFromOfflineQueue(localId))}
        onClose={() => setQueueModalOpen(false)}
      />

      <ReportDetailCard
        report={selectedReport}
        currentRainMm={weather.currentMm}
        userVote={selectedReport ? votes[selectedReport.id] : null}
        onClose={() => setSelectedReportId(null)}
        onVote={handleVote}
        onFlag={async (rep, turnstileToken = '') => {
          try {
            await DataService.flagReport(rep.id, 'Dilaporkan warga melalui tombol Laporkan konten', turnstileToken);
            showToast('Terima kasih. Laporan konten telah dikirim untuk ditinjau pengelola.', 'info');
          } catch (err) {
            showToast(err.message || 'Gagal melaporkan konten.', 'error');
          }
        }}
      />

      {!liteMode && (
      <>
      {!selectedReport && (
        <ProximityRiskCard
          userLocation={userLocation}
          reports={reports}
          isSimMode={isSimMode}
          simDuration={simDuration}
          simIntensity={simIntensity}
          musiHighTide={musiHighTide}
          nilaiHujan={weather.potensiHujan}
          weatherAgeMinutes={weatherAgeMinutes}
          onPickTestLocation={() => {
            setPickPurpose('proximity');
            setIsPickMode(true);
          }}
          onFlyTo={(lat, lng) => setFlyTarget({ lat, lng, zoom: 15, ts: Date.now() })}
          onClose={() => setUserLocation(null)}
          onToast={showToast}
        />
      )}

      {/* Bottom Right Action Buttons: Cek Sekitar Saya + Lapor Banjir */}
      <div className="fixed bottom-3 right-3 sm:bottom-4 sm:right-4 z-30 flex items-center gap-2">
        <button
          type="button"
          onClick={handleCheckMyLocation}
          className="min-h-[44px] min-w-[44px] flex items-center gap-1.5 bg-white hover:bg-slate-50 text-slate-800 border border-slate-200 font-bold text-xs sm:text-sm px-3.5 py-2.5 sm:px-4 sm:py-3.5 rounded-full shadow-lg transition"
          title="Cek potensi banjir di sekitar lokasi Anda"
        >
          <Navigation className="w-4 h-4 text-blue-600" />
          <span>Cek Sekitar Saya</span>
        </button>
        <button
          type="button"
          onClick={() => setReportModalOpen(true)}
          className="min-h-[44px] min-w-[152px] sm:min-w-[44px] flex items-center justify-center gap-1.5 sm:gap-2 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs sm:text-sm px-5 py-2.5 sm:px-5 sm:py-3.5 rounded-full shadow-xl transition"
        >
          <PlusCircle className="w-4 h-4 sm:w-5 sm:h-5" />
          <span>Lapor Banjir</span>
        </button>
      </div>
      </>
      )}

      <ReportFormModal
        isOnline={isOnline}
        requireVerification={isSupabaseConfigured}
        isOpen={reportModalOpen}
        isPicking={isPickMode && pickPurpose === 'report'}
        pickedCoords={pickedCoords}
        onClose={() => setReportModalOpen(false)}
        onStartPickOnMap={() => { if (liteMode) { setLiteMode(false); saveLiteMode(false); } setPickPurpose('report'); setReportModalOpen(false); setIsPickMode(true); }}
        onSubmitReport={handleSubmitReport}
        onToast={showToast}
      />

      <AboutMethodModal isOpen={aboutModalOpen} onClose={() => setAboutModalOpen(false)} />

      <PostFloodHealthModal
        isOpen={healthModalOpen}
        onClose={() => setHealthModalOpen(false)}
        reports={reports}
        userLocation={userLocation}
        onFlyTo={(lat, lng) => {
          setLayerVisibility((prev) => ({ ...prev, facilities: true }));
          setFlyTarget({ lat, lng, zoom: 15, ts: Date.now() });
        }}
      />

      <TelegramAlertModal
        isOpen={telegramModalOpen}
        onClose={() => setTelegramModalOpen(false)}
        userLocation={userLocation}
        onToast={showToast}
      />

      <ArchiveModal
        isOpen={archiveModalOpen}
        onClose={() => setArchiveModalOpen(false)}
        onToast={showToast}
      />

      <RouteCheckModal
        isOpen={routeModalOpen}
        onClose={() => setRouteModalOpen(false)}
        reports={reports}
        hotspotEvaluations={hotspotEvaluations}
        userLocation={userLocation}
        onToast={showToast}
      />

      <ErrorBoundary inline label="Kartu Share" onReset={() => setShareModalOpen(false)}>
        <ShareCardModal
          isOpen={shareModalOpen}
          onClose={() => setShareModalOpen(false)}
          weather={weather}
          weatherAlert={weatherAlert}
          reports={reports}
          onToast={showToast}
        />
      </ErrorBoundary>

      {/* Login Admin Modal */}
      {loginModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-sm border border-slate-200 overflow-hidden">
            <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between">
              <h2 className="text-sm font-bold">Masuk Pengelola</h2>
              <button type="button" onClick={() => setLoginModalOpen(false)} aria-label="Tutup modal login"><X className="w-4 h-4" /></button>
            </div>
            <form onSubmit={handleAdminLogin} className="p-5 space-y-4">
              <div>
                <label htmlFor="login-email" className="block text-xs font-semibold text-slate-700 mb-1">Email Pengelola</label>
                <input id="login-email" type="email" autoComplete="username" placeholder="Email akun pengelola" required value={loginEmail} onChange={(e) => setLoginEmail(e.target.value)} className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs" />
              </div>
              <div>
                <label htmlFor="login-password" className="block text-xs font-semibold text-slate-700 mb-1">Password</label>
                <input id="login-password" type="password" autoComplete="current-password" required value={loginPassword} onChange={(e) => setLoginPassword(e.target.value)} placeholder="Masukkan password..." className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs" />
                {!isSupabaseConfigured && (
                  <p className="text-[11px] text-slate-400 mt-1">PIN simulasi lokal: <code>admin123</code></p>
                )}
              </div>
              {loginError && <p className="text-xs font-semibold text-red-600 bg-red-50 px-3 py-2 rounded-xl">{loginError}</p>}
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setLoginModalOpen(false)} className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600">Batal</button>
                <button type="submit" className="px-5 py-2 rounded-xl text-xs font-bold bg-slate-900 text-white">Masuk</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showAdminDashboard && (
        <AdminDashboard
          reports={reports}
          riskLayers={riskLayers}
          weather={weather}
          onBack={() => setShowAdminDashboard(false)}
          onLogout={async () => {
            await DataService.signOutAdmin();
            setAdminLoggedIn(false);
            setShowAdminDashboard(false);
            showToast('Keluar dari sesi pengelola.', 'info');
          }}
          onToggleVerify={async (rep) => {
            const next = !rep.is_verified;
            const ok = await runModeration(rep.id, next ? 'verify' : 'unverify', { is_verified: next });
            if (ok) showToast(next ? 'Laporan ditandai ditinjau.' : 'Status tinjauan dibatalkan.', 'success');
          }}
          onChangeStatus={async (id, val) => {
            const ok = val === 'receded'
              ? await runModeration(id, 'recede', { status: 'receded' })
              : await runModeration(id, 'set_severity', { status: 'active', severity: val }, val);
            if (ok) showToast('Status laporan diperbarui.', 'success');
          }}
          onHideReport={async (id) => {
            const ok = await runModeration(id, 'hide', { status: 'hidden' });
            if (ok) showToast('Laporan disembunyikan dan dicatat di log.', 'info');
          }}
          onUnhideReport={async (id) => {
            const ok = await runModeration(id, 'unhide', { status: 'active' });
            if (ok) showToast('Laporan ditampilkan lagi selama masih berlaku.', 'success');
          }}
          onDeleteReport={async (rep) => {
            const ok = await runModeration(rep.id, 'delete', null);
            if (ok) showToast('Laporan dihapus.', 'info');
          }}
          onUploadGeoJSON={async (layer) => {
            const created = await DataService.addRiskLayer(layer);
            setRiskLayers((prev) => [created, ...prev]);
            showToast(`Layer "${created.layer_name}" ditambahkan!`, 'success');
          }}
          onToggleRiskLayer={async (lyr) => {
            const updated = await DataService.toggleRiskLayer(lyr);
            setRiskLayers((prev) => prev.map((l) => (l.id === updated.id ? updated : l)));
          }}
          onDeleteRiskLayer={async (id) => {
            await DataService.deleteRiskLayer(id);
            setRiskLayers((prev) => prev.filter((l) => l.id !== id));
            showToast('Layer risiko dihapus.', 'info');
          }}
          onResetLocal={() => {
            DataService.resetLocalSimulation();
            setVotes({});
            loadAll();
            showToast('Data simulasi lokal dikembalikan.', 'success');
          }}
          onToast={showToast}
        />
      )}

      {/* Toast */}
      {toast && (
        <div
          className={`fixed top-20 right-4 z-50 px-4 py-2.5 rounded-xl shadow-lg text-xs font-semibold text-white ${
            toast.type === 'success' ? 'bg-emerald-600' : toast.type === 'error' ? 'bg-red-600' : toast.type === 'warning' ? 'bg-amber-500 text-slate-900' : 'bg-slate-900'
          }`}
        >
          {toast.message}
        </div>
      )}
    </div>
  );
}
