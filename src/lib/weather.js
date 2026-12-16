const OPEN_METEO_URL =
  'https://api.open-meteo.com/v1/forecast?latitude=-2.9761&longitude=104.7754&current=precipitation,rain,weather_code&hourly=precipitation,precipitation_probability&daily=precipitation_sum&past_days=7&timezone=Asia%2FJakarta';

export function buildUnavailableWeather() {
  return {
    source: 'unavailable',
    currentMm: null,
    prob3h: null,
    todayMm: null,
    hourlyForecastMm: [null, null, null],
    rainWindow: null,
    upcomingPeak: null,
    dailyDates: [],
    dailyRainMm: [],
    bmkgAlerts: [],
    bmkgStatus: 'unknown', // 'ok' | 'empty' | 'error'
    fetchedAtMs: null,
    updatedAt: 'Data cuaca tidak tersedia'
  };
}

export function getWeatherAgeMinutes(weather) {
  if (!weather || weather.source !== 'live' || weather.fetchedAtMs == null) return null;
  return Math.max(0, Math.floor((Date.now() - weather.fetchedAtMs) / 60000));
}

// Kategori curah hujan harian mengacu standar BMKG (iklim.bmkg.go.id):
// > 100 mm/hari: Sangat Lebat | 50–100 mm/hari: Lebat | 20–50 mm/hari: Sedang | 0.5–20 mm/hari: Ringan
export function getWeatherAlertStatus(todayMm, source = 'live') {
  if (source !== 'live' || todayMm === null || !Number.isFinite(todayMm)) {
    return {
      label: 'Data cuaca tidak tersedia',
      shortLabel: 'Cuaca N/A',
      classes: 'bg-slate-100 text-slate-700 border-slate-200',
      headerBox: 'bg-slate-100 border-slate-200',
      headerText: 'text-slate-700'
    };
  }
  if (todayMm > 100) {
    return {
      label: 'Potensi hujan sangat lebat hari ini (>100 mm/hari, standar BMKG)',
      shortLabel: 'Hujan Sangat Lebat',
      classes: 'bg-red-50 text-red-700 border-red-200',
      headerBox: 'bg-red-50 border-red-100',
      headerText: 'text-red-700'
    };
  }
  if (todayMm >= 50) {
    return {
      label: 'Potensi hujan lebat hari ini (50–100 mm/hari, standar BMKG)',
      shortLabel: 'Potensi Hujan Lebat',
      classes: 'bg-red-50 text-red-700 border-red-200',
      headerBox: 'bg-red-50 border-red-100',
      headerText: 'text-red-700'
    };
  }
  if (todayMm >= 20) {
    return {
      label: 'Potensi hujan sedang hari ini (20–50 mm/hari, standar BMKG)',
      shortLabel: 'Potensi Hujan Sedang',
      classes: 'bg-amber-50 text-amber-800 border-amber-200',
      headerBox: 'bg-amber-50 border-amber-100',
      headerText: 'text-amber-700'
    };
  }
  if (todayMm >= 0.5) {
    return {
      label: 'Potensi hujan ringan hari ini (0,5–20 mm/hari, standar BMKG)',
      shortLabel: 'Potensi Hujan Ringan',
      classes: 'bg-sky-50 text-sky-800 border-sky-200',
      headerBox: 'bg-sky-50 border-sky-100',
      headerText: 'text-sky-700'
    };
  }
  return {
    label: 'Belum ada indikasi hujan bermakna hari ini',
    shortLabel: 'Prakiraan Ringan',
    classes: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    headerBox: 'bg-emerald-50 border-emerald-100',
    headerText: 'text-emerald-700'
  };
}


function computeTodayRainWindow(hourly, todayStr, hourPrefix) {
  if (!Array.isArray(hourly?.time)) return null;
  const times = hourly.time;
  const precips = hourly.precipitation || [];
  const probs = hourly.precipitation_probability || [];

  const todayIndices = [];
  for (let i = 0; i < times.length; i++) {
    if (typeof times[i] === 'string' && times[i].startsWith(todayStr)) {
      todayIndices.push(i);
    }
  }
  if (!todayIndices.length) return null;

  const upcoming = todayIndices.filter((i) => times[i] >= hourPrefix);
  const pool = upcoming.length ? upcoming : todayIndices;

  let peakIdx = pool[0];
  let bestScore = -1;
  for (const i of pool) {
    const mm = Number(precips[i] ?? 0);
    const prob = Number(probs[i] ?? 0);
    const score = (Number.isFinite(mm) ? mm : 0) * 100 + (Number.isFinite(prob) ? prob : 0);
    if (score > bestScore) {
      bestScore = score;
      peakIdx = i;
    }
  }

  const peakMm = Number((Number(precips[peakIdx] ?? 0)).toFixed(1));
  const peakProb = Math.round(Number(probs[peakIdx] ?? 0));
  const peakHour = `${times[peakIdx].slice(11, 13)}.00 WIB`;

  const rainyHours = pool.filter((i) => {
    const mm = Number(precips[i] ?? 0);
    const prob = Number(probs[i] ?? 0);
    return mm >= 0.5 || prob >= 50;
  });

  let windowLabel = peakHour;
  if (rainyHours.length >= 2) {
    const firstH = times[rainyHours[0]].slice(11, 13);
    const lastH = times[rainyHours[rainyHours.length - 1]].slice(11, 13);
    windowLabel = firstH === lastH ? `${firstH}.00 WIB` : `${firstH}.00–${lastH}.00 WIB`;
  }

  return {
    windowLabel,
    peakHour,
    peakMm,
    peakProb
  };
}

export async function fetchLiveWeatherAndAlerts() {
  const weather = buildUnavailableWeather();

  try {
    const res = await fetch(OPEN_METEO_URL);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();

    const rawCurrent = data?.current?.precipitation ?? data?.current?.rain ?? null;
    const currentMm = rawCurrent !== null && Number.isFinite(Number(rawCurrent))
      ? Number(Number(rawCurrent).toFixed(1))
      : null;

    const todayStr = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jakarta' });

    let prob3h = null;
    let hourlyForecastMm = [null, null, null];
    let rainWindow = null;
    let upcomingPeak = null;
    if (Array.isArray(data?.hourly?.time)) {
      const hourPrefix = new Date()
        .toLocaleString('sv-SE', { timeZone: 'Asia/Jakarta' })
        .slice(0, 13)
        .replace(' ', 'T');
      let idx = data.hourly.time.findIndex((t) => t.startsWith(hourPrefix));
      if (idx < 0) idx = Math.max(0, data.hourly.time.length - 24);

      if (Array.isArray(data.hourly.precipitation_probability)) {
        const probSlice = data.hourly.precipitation_probability
          .slice(idx, idx + 3)
          .map((v) => (v === null || v === undefined ? null : Number(v)))
          .filter((v) => v !== null && Number.isFinite(v));
        prob3h = probSlice.length ? Math.round(Math.max(...probSlice)) : null;
      }

      if (Array.isArray(data.hourly.precipitation)) {
        const rainSlice = data.hourly.precipitation
          .slice(idx, idx + 3)
          .map((v) => (v === null || v === undefined ? null : Number(v)));
        hourlyForecastMm = [0, 1, 2].map((offset) => {
          const val = rainSlice[offset];
          return val !== undefined && val !== null && Number.isFinite(val)
            ? Number(val.toFixed(1))
            : null;
        });
      }
      rainWindow = computeTodayRainWindow(data.hourly, todayStr, hourPrefix);
      // Puncak hujan 1–12 jam ke depan (untuk status "Nanti" pada 11 titik rawan)
      if (Array.isArray(data.hourly.precipitation)) {
        const next12 = [];
        for (let offset = 1; offset <= 12; offset++) {
          const i = idx + offset;
          if (i >= data.hourly.time.length) break;
          const mm = Number(data.hourly.precipitation[i] ?? 0);
          const prob = Number(data.hourly.precipitation_probability?.[i] ?? 0);
          next12.push({
            time: data.hourly.time[i],
            hourLabel: `${String(data.hourly.time[i]).slice(11, 13)}.00 WIB`,
            mm: Number.isFinite(mm) ? mm : 0,
            prob: Number.isFinite(prob) ? prob : 0
          });
        }
        if (next12.length) {
          let best = next12[0];
          for (const h of next12) {
            if (h.mm > best.mm) best = h;
          }
          let max3hSum = 0;
          let max3hStart = next12[0].hourLabel;
          for (let j = 0; j < next12.length; j++) {
            const sum3 = next12.slice(j, j + 3).reduce((acc, x) => acc + x.mm, 0);
            if (sum3 > max3hSum) {
              max3hSum = sum3;
              max3hStart = next12[j].hourLabel;
            }
          }
          upcomingPeak = {
            peakMm: Number(best.mm.toFixed(1)),
            peakHour: best.hourLabel,
            peakProb: Math.round(best.prob),
            max3hSum: Number(max3hSum.toFixed(1)),
            max3hStart
          };
        }
      }
    }

    const allDates = data?.daily?.time ?? [];
    const allSum = data?.daily?.precipitation_sum ?? [];
    let todayIdx = allDates.indexOf(todayStr);
    if (todayIdx < 0 && allDates.length > 0) todayIdx = Math.min(7, allDates.length - 1);

    const startIdx = Math.max(0, todayIdx - 6);
    const dailyDates = todayIdx >= 0 ? allDates.slice(startIdx, todayIdx + 1) : [];
    const dailyRainMm = todayIdx >= 0
      ? allSum.slice(startIdx, todayIdx + 1).map((v) => Number((v ?? 0).toFixed(1)))
      : [];
    const rawToday = todayIdx >= 0 ? allSum[todayIdx] : null;
    const todayMm = rawToday !== null && rawToday !== undefined && Number.isFinite(Number(rawToday))
      ? Number(Number(rawToday).toFixed(1))
      : null;

    const nowMs = Date.now();
    weather.source = 'live';
    weather.currentMm = currentMm;
    weather.prob3h = prob3h;
    weather.todayMm = todayMm;
    weather.hourlyForecastMm = hourlyForecastMm;
    weather.rainWindow = rainWindow;
    weather.upcomingPeak = upcomingPeak;
    weather.dailyDates = dailyDates;
    weather.dailyRainMm = dailyRainMm;
    weather.fetchedAtMs = nowMs;
    weather.updatedAt = `Prakiraan • Open-Meteo • ${new Date(nowMs).toLocaleTimeString('id-ID', {
      hour: '2-digit',
      minute: '2-digit'
    })} WIB`;
  } catch {
    // Tetap gunakan unavailable jika API gagal; jangan diam-diam memakai angka cadangan
  }

  // Ambil Peringatan Dini BMKG Sumatera Selatan lewat Cloudflare Pages Function (/api/bmkg)
  try {
    const bmkgRes = await fetch('/api/bmkg?type=alerts');
    if (!bmkgRes.ok) {
      weather.bmkgStatus = 'error';
    } else {
      const bmkgJson = await bmkgRes.json();
      if (bmkgJson?.ok && Array.isArray(bmkgJson.alerts)) {
        weather.bmkgAlerts = bmkgJson.alerts;
        weather.bmkgStatus = bmkgJson.alerts.length > 0 ? 'ok' : 'empty';
      } else {
        weather.bmkgStatus = 'error';
      }
    }
  } catch {
    weather.bmkgStatus = 'error';
  }

  return weather;
}
