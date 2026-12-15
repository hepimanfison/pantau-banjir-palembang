const OPEN_METEO_URL =
  'https://api.open-meteo.com/v1/forecast?latitude=-2.9761&longitude=104.7754&current=precipitation,rain,weather_code&hourly=precipitation_probability&daily=precipitation_sum&past_days=7&timezone=Asia%2FJakarta';

export function buildFallbackWeather() {
  const dates = [];
  const rain = [4.2, 12.8, 28.5, 8.4, 3.1, 18.6, 24.4];
  for (let i = 6; i >= 0; i--) {
    const d = new Date(Date.now() - i * 86400000);
    dates.push(d.toISOString().slice(0, 10));
  }
  return {
    source: 'fallback',
    currentMm: 6.4,
    prob3h: 78,
    todayMm: 24.4,
    dailyDates: dates,
    dailyRainMm: rain,
    bmkgAlerts: [],
    updatedAt: 'Simulasi 7 hari (API offline)'
  };
}

export function getWeatherAlertStatus(todayMm) {
  if (todayMm > 20) {
    return {
      label: 'Siaga Banjir / Hujan Ekstrem',
      shortLabel: 'Siaga Banjir',
      classes: 'bg-red-50 text-red-700 border-red-200',
      headerBox: 'bg-red-50 border-red-100',
      headerText: 'text-red-700'
    };
  }
  if (todayMm >= 5) {
    return {
      label: 'Waspada Hujan Lebat',
      shortLabel: 'Waspada',
      classes: 'bg-amber-50 text-amber-800 border-amber-200',
      headerBox: 'bg-amber-50 border-amber-100',
      headerText: 'text-amber-700'
    };
  }
  return {
    label: 'Normal',
    shortLabel: 'Normal',
    classes: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    headerBox: 'bg-emerald-50 border-emerald-100',
    headerText: 'text-emerald-700'
  };
}

export async function fetchLiveWeatherAndAlerts() {
  let weather = buildFallbackWeather();

  try {
    const res = await fetch(OPEN_METEO_URL);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();

    const currentMm = Number(data?.current?.precipitation ?? data?.current?.rain ?? 0);
    const todayStr = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jakarta' });

    let prob3h = 0;
    if (data?.hourly?.time && data?.hourly?.precipitation_probability) {
      const hourPrefix = new Date()
        .toLocaleString('sv-SE', { timeZone: 'Asia/Jakarta' })
        .slice(0, 13)
        .replace(' ', 'T');
      let idx = data.hourly.time.findIndex((t) => t.startsWith(hourPrefix));
      if (idx < 0) idx = Math.max(0, data.hourly.time.length - 24);
      const slice = data.hourly.precipitation_probability.slice(idx, idx + 3).map((v) => Number(v || 0));
      prob3h = slice.length ? Math.round(Math.max(...slice)) : 0;
    }

    const allDates = data?.daily?.time || [];
    const allSum = data?.daily?.precipitation_sum || [];
    let todayIdx = allDates.indexOf(todayStr);
    if (todayIdx < 0) todayIdx = Math.min(7, allDates.length - 1);

    const startIdx = Math.max(0, todayIdx - 6);
    const dailyDates = allDates.slice(startIdx, todayIdx + 1);
    const dailyRainMm = allSum.slice(startIdx, todayIdx + 1).map((v) => Number((v || 0).toFixed(1)));
    const todayMm = Number((allSum[todayIdx] ?? 0).toFixed(1));

    weather = {
      source: 'live',
      currentMm: Number(currentMm.toFixed(1)),
      prob3h,
      todayMm,
      dailyDates,
      dailyRainMm,
      bmkgAlerts: [],
      updatedAt: 'Open-Meteo Live • ' + new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })
    };
  } catch {
    // Tetap gunakan fallback 7 hari jika jaringan sedang offline
  }

  // Ambil Peringatan Dini BMKG Sumatera Selatan lewat Cloudflare Pages Function (/api/bmkg)
  try {
    const bmkgRes = await fetch('/api/bmkg?type=alerts');
    if (bmkgRes.ok) {
      const bmkgJson = await bmkgRes.json();
      if (bmkgJson?.ok && Array.isArray(bmkgJson.alerts)) {
        weather.bmkgAlerts = bmkgJson.alerts;
      }
    }
  } catch {
    // Abaikan diam-diam saat dijalankan di dev lokal tanpa Wrangler
  }

  return weather;
}
