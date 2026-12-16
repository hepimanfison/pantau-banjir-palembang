import { ambilNilaiHujan } from './potensiBanjir.js';

const OPEN_METEO_MARINE_URL =
  'https://marine-api.open-meteo.com/v1/marine?latitude=-2.15&longitude=105.05&hourly=sea_level_height_msl&timezone=Asia%2FJakarta&forecast_days=2';
const MUSI_PHASE_LAG_HOURS = 4; // Estimasi jeda propagasi gelombang pasang dari Muara Sungsang ke Kota Palembang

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
    potensiHujan: null,
    musiTide: null,
    dailyDates: [],
    dailyRainMm: [],
    bmkgAlerts: [],
    bmkgStatus: 'unknown', // 'ok' | 'empty' | 'stale' | 'error'
    bmkgFetchedAt: null,
    bmkgIsStale: false,
    bmkgSourceUrl: 'https://www.bmkg.go.id/alerts/nowcast/id',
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


function parseHourNumber(label) {
  if (!label) return null;
  const m = String(label).match(/^(\d{1,2})/);
  return m ? Number(m[1]) : null;
}

function computeMusiTide(marineData, todayStr, nowHourNum, rainWindow, upcomingPeak) {
  const times = marineData?.hourly?.time;
  const heights = marineData?.hourly?.sea_level_height_msl;
  if (!Array.isArray(times) || !Array.isArray(heights) || !times.length) return null;

  // Bangun seri estimasi pasang di Palembang dengan menggeser waktu Muara Sungsang +4 jam
  const shiftedToday = [];
  for (let i = 0; i < times.length; i++) {
    const val = heights[i];
    if (val === null || val === undefined || !Number.isFinite(Number(val))) continue;
    const ms = Date.parse(`${times[i]}:00+07:00`);
    if (!Number.isFinite(ms)) continue;
    const plgMs = ms + MUSI_PHASE_LAG_HOURS * 3600 * 1000;
    const plgDate = new Date(plgMs);
    const plgDay = plgDate.toLocaleDateString('en-CA', { timeZone: 'Asia/Jakarta' });
    if (plgDay !== todayStr) continue;
    const plgHour = Number(
      plgDate.toLocaleTimeString('en-GB', { timeZone: 'Asia/Jakarta', hour: '2-digit', hour12: false })
    );
    shiftedToday.push({
      hour: plgHour,
      hourLabel: `${String(plgHour).padStart(2, '0')}.00 WIB`,
      heightM: Number(Number(val).toFixed(2))
    });
  }

  if (shiftedToday.length < 4) return null;
  shiftedToday.sort((a, b) => a.hour - b.hour);

  let peak = shiftedToday[0];
  let low = shiftedToday[0];
  for (const pt of shiftedToday) {
    if (pt.heightM > peak.heightM) peak = pt;
    if (pt.heightM < low.heightM) low = pt;
  }

  const range = Math.max(0.1, peak.heightM - low.heightM);
  const highThreshold = peak.heightM - range * 0.2;
  const highHours = shiftedToday.filter((pt) => pt.heightM >= highThreshold);
  const peakStartH = (peak.hour + 23) % 24;
  const peakEndH = (peak.hour + 1) % 24;
  const peakRangeLabel = `sekitar ${String(peakStartH).padStart(2, '0')}.00–${String(peakEndH).padStart(2, '0')}.00 WIB`;
  const highWindowLabel =
    highHours.length >= 2
      ? `${String(highHours[0].hour).padStart(2, '0')}.00–${String(highHours[highHours.length - 1].hour).padStart(2, '0')}.00 WIB`
      : peakRangeLabel;

  // Tren pasang saat ini
  const currIdx = shiftedToday.findIndex((pt) => pt.hour >= nowHourNum);
  const idxUse = currIdx >= 0 ? currIdx : shiftedToday.length - 1;
  const currPt = shiftedToday[idxUse];
  const nextPt = shiftedToday[Math.min(shiftedToday.length - 1, idxUse + 1)];
  let trend = 'Sedang Surut';
  if (Math.abs(currPt.hour - peak.hour) <= 1) {
    trend = 'Mendekati Puncak Pasang';
  } else if (nextPt.heightM > currPt.heightM + 0.03) {
    trend = 'Sedang Naik';
  }

  // Cek apakah puncak hujan hari ini bertepatan (±2 jam) dengan estimasi pasang tertinggi Musi
  const rainCandidate =
    rainWindow && (rainWindow.peakMm >= 1 || rainWindow.peakProb >= 60)
      ? { hourLabel: rainWindow.peakHour, mm: rainWindow.peakMm, prob: rainWindow.peakProb }
      : upcomingPeak && (upcomingPeak.peakMm >= 1 || upcomingPeak.peakProb >= 60)
        ? { hourLabel: upcomingPeak.peakHour, mm: upcomingPeak.peakMm, prob: upcomingPeak.peakProb }
        : null;

  let rainOverlap = false;
  let overlapMessage = '';
  if (rainCandidate) {
    const rainH = parseHourNumber(rainCandidate.hourLabel);
    if (rainH !== null && Math.abs(rainH - peak.hour) <= 2) {
      rainOverlap = true;
      overlapMessage = `Puncak hujan (${rainCandidate.hourLabel}) berdekatan dengan estimasi pasang tertinggi Musi (${peakRangeLabel}) — aliran drainase ke Musi berpotensi melambat.`;
    }
  }

  return {
    peakHour: peak.hour,
    peakHourLabel: peak.hourLabel,
    peakRangeLabel,
    peakHeightM: peak.heightM,
    highWindowLabel,
    trend,
    rainOverlap,
    overlapMessage,
    sourceNote: 'Estimasi propagasi (+4 jam) dari model pasang Muara Sungsang (Open-Meteo Marine), bukan sensor AWLR fisik.'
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
      // Puncak hujan 1–12 jam ke depan (dipakai untuk membandingkan dengan pasang Musi)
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
    weather.potensiHujan = await ambilNilaiHujan();

    // Ambil estimasi pasang surut Muara Sungsang (Open-Meteo Marine) untuk Sungai Musi
    try {
      const mRes = await fetch(OPEN_METEO_MARINE_URL);
      if (mRes.ok) {
        const mData = await mRes.json();
        const nowH = Number(
          new Date().toLocaleTimeString('en-GB', { timeZone: 'Asia/Jakarta', hour: '2-digit', hour12: false })
        );
        weather.musiTide = computeMusiTide(mData, todayStr, nowH, rainWindow, upcomingPeak);
      }
    } catch {
      weather.musiTide = null;
    }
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
      weather.bmkgFetchedAt = bmkgJson?.fetched_at || null;
      weather.bmkgIsStale = Boolean(bmkgJson?.is_stale);
      if (bmkgJson?.source_url) weather.bmkgSourceUrl = bmkgJson.source_url;
      if (bmkgJson?.ok && Array.isArray(bmkgJson.alerts)) {
        weather.bmkgAlerts = bmkgJson.alerts;
        if (bmkgJson.alerts.length > 0) {
          weather.bmkgStatus = 'ok';
        } else if (bmkgJson.status === 'stale' || bmkgJson.is_stale) {
          weather.bmkgStatus = 'stale';
        } else {
          weather.bmkgStatus = 'empty';
        }
      } else {
        weather.bmkgStatus = 'error';
      }
    }
  } catch {
    weather.bmkgStatus = 'error';
  }

  return weather;
}
