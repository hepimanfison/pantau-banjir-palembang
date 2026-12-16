const CACHE_KEYS = {
  REPORTS: 'palembang_c7_cache_reports_v1',
  WEATHER: 'palembang_c7_cache_weather_v1',
  OFFLINE_QUEUE: 'palembang_c7_offline_queue_v1',
  LITE_MODE: 'palembang_c7_lite_mode_v1'
};

function readJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function writeJson(key, val) {
  try {
    localStorage.setItem(key, JSON.stringify(val));
    return true;
  } catch {
    return false;
  }
}

export function getSavedLiteMode() {
  try {
    return localStorage.getItem(CACHE_KEYS.LITE_MODE) === '1';
  } catch {
    return false;
  }
}

export function saveLiteMode(enabled) {
  try {
    localStorage.setItem(CACHE_KEYS.LITE_MODE, enabled ? '1' : '0');
  } catch {}
}

export function saveCachedReports(reports) {
  if (!Array.isArray(reports)) return;
  writeJson(CACHE_KEYS.REPORTS, {
    savedAt: new Date().toISOString(),
    data: reports.slice(0, 150)
  });
}

export function loadCachedReports() {
  const entry = readJson(CACHE_KEYS.REPORTS, null);
  if (!entry || !Array.isArray(entry.data)) return null;
  return entry;
}

export function saveCachedWeather(weather) {
  if (!weather || weather.source !== 'live') return;
  writeJson(CACHE_KEYS.WEATHER, {
    savedAt: new Date().toISOString(),
    data: weather
  });
}

export function loadCachedWeather() {
  const entry = readJson(CACHE_KEYS.WEATHER, null);
  if (!entry || !entry.data) return null;
  return entry;
}

export function getOfflineQueue() {
  const q = readJson(CACHE_KEYS.OFFLINE_QUEUE, []);
  return Array.isArray(q) ? q : [];
}

export function addToOfflineQueue(form) {
  const current = getOfflineQueue();
  const safePhoto =
    typeof form.photoDataUrl === 'string' && form.photoDataUrl.length <= 260000
      ? form.photoDataUrl
      : '';
  const item = {
    localId: `offline-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    queuedAt: new Date().toISOString(),
    location_name: form.location_name,
    latitude: form.latitude,
    longitude: form.longitude,
    severity: form.severity,
    water_depth_cm: form.water_depth_cm,
    depth_category: form.depth_category || 'tidak_tahu',
    description: form.description || '',
    photoDataUrl: safePhoto,
    status: 'pending_offline'
  };
  const next = [item, ...current].slice(0, 20);
  writeJson(CACHE_KEYS.OFFLINE_QUEUE, next);
  return { item, queue: next };
}

export function removeFromOfflineQueue(localId) {
  const next = getOfflineQueue().filter((item) => item.localId !== localId);
  writeJson(CACHE_KEYS.OFFLINE_QUEUE, next);
  return next;
}

export function formatCacheTimestamp(iso) {
  if (!iso) return 'waktu tidak diketahui';
  try {
    return (
      new Date(iso).toLocaleString('id-ID', {
        day: '2-digit',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit'
      }) + ' WIB'
    );
  } catch {
    return iso;
  }
}

export function dataUrlToBlob(dataUrl) {
  if (!dataUrl || !dataUrl.startsWith('data:')) return null;
  try {
    const [header, b64] = dataUrl.split(',');
    const mimeMatch = header.match(/data:([^;]+);base64/);
    const mime = mimeMatch ? mimeMatch[1] : 'image/jpeg';
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new Blob([bytes], { type: mime });
  } catch {
    return null;
  }
}
