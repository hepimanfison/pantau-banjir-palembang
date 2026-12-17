import { supabase, isSupabaseConfigured } from './supabase';
import { titikRawanTerdekat } from './geo';
import { KOLOM_TITIK } from './titikRawan';

const STORAGE_KEYS = {
  REPORTS: 'palembang_flood_reports_v2',
  RISK_LAYERS: 'palembang_risk_layers_v2',
  VOTES: 'palembang_flood_votes_v2',
  DEVICE_TOKEN: 'palembang_device_token_v1'
};

// Kolom publik eksplisit sesuai Bagian 7 (reporter_hash tidak pernah diminta publik)
const PUBLIC_REPORT_COLUMNS =
  'id,created_at,expires_at,location_name,latitude,longitude,severity,water_depth_cm,depth_category,description,photo_url,status,is_verified,still_flooded_count,receded_count,in_risk_zone,pendukung';

function getOrCreateDeviceToken() {
  try {
    let tok = localStorage.getItem(STORAGE_KEYS.DEVICE_TOKEN);
    if (!tok) {
      tok =
        typeof crypto !== 'undefined' && crypto.randomUUID
          ? crypto.randomUUID()
          : `dev-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
      localStorage.setItem(STORAGE_KEYS.DEVICE_TOKEN, tok);
    }
    return tok;
  } catch {
    return `ephemeral-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  }
}

function safeGet(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function safeSet(key, val) {
  try {
    localStorage.setItem(key, JSON.stringify(val));
  } catch {
    // Quota atau mode privasi
  }
}

/**
 * Data simulasi HANYA digunakan ketika VITE_SUPABASE_URL belum diisi.
 * Begitu Supabase aktif, data dummy OTOMATIS dimatikan agar publik hanya melihat data real.
 */
export function getLocalMockReports() {
  const now = Date.now();
  const hr = 3600 * 1000;
  const day = 24 * hr;
  return [
    {
      id: 'sim-001',
      created_at: new Date(now - 25 * 60 * 1000).toISOString(),
      location_name: 'Jl. Basuki Rahmat / Simpang Patal',
      latitude: -2.9577,
      longitude: 104.7418,
      severity: 'high',
      water_depth_cm: 85,
      description: '[Mode Lokal] Genangan tinggi di kedua lajur arah Simpang Patal. Motor disarankan memutar.',
      photo_url: '',
      status: 'active',
      is_verified: true,
      still_flooded_count: 14,
      receded_count: 1,
      in_risk_zone: true
    },
    {
      id: 'sim-002',
      created_at: new Date(now - 2 * hr).toISOString(),
      location_name: 'Simpang Polda / Jl. Jend. Sudirman',
      latitude: -2.96075,
      longitude: 104.73825,
      severity: 'medium',
      water_depth_cm: 45,
      description: '[Mode Lokal] Genangan setinggi setengah ban mobil, lalu lintas melambat.',
      photo_url: '',
      status: 'active',
      is_verified: true,
      still_flooded_count: 9,
      receded_count: 2,
      in_risk_zone: true
    },
    {
      id: 'sim-003',
      created_at: new Date(now - 1 * day).toISOString(),
      location_name: 'Jl. Demang Lebar Daun (Simpang Parameswara)',
      latitude: -2.9926,
      longitude: 104.7268,
      severity: 'medium',
      water_depth_cm: 50,
      description: '[Mode Lokal] Luapan drainase di sisi kiri jalan menuju Bukit Lama.',
      photo_url: '',
      status: 'active',
      is_verified: false,
      still_flooded_count: 6,
      receded_count: 1,
      in_risk_zone: true
    }
  ];
}

export const DataService = {
  isProductionSupabase: isSupabaseConfigured,

  getVotes() {
    return safeGet(STORAGE_KEYS.VOTES, {});
  },

  saveVotes(votes) {
    safeSet(STORAGE_KEYS.VOTES, votes);
  },

  isReportActiveWindow(rep) {
    const nowMs = Date.now();
    const expMs = rep.expires_at
      ? new Date(rep.expires_at).getTime()
      : new Date(rep.created_at).getTime() + 3 * 3600 * 1000;
    return Number.isFinite(expMs) && expMs > nowMs;
  },

  async fetchReports() {
    if (isSupabaseConfigured) {
      const { data, error } = await supabase
        .from('flood_reports')
        .select(PUBLIC_REPORT_COLUMNS)
        .in('status', ['active', 'receded'])
        .order('created_at', { ascending: false });
      if (error) throw error;
      return (data || []).filter((r) => this.isReportActiveWindow(r));
    }
    const saved = safeGet(STORAGE_KEYS.REPORTS, null);
    const list = Array.isArray(saved) ? saved : getLocalMockReports();
    return list.filter((r) => this.isReportActiveWindow(r));
  },

  /** Titik rawan dari berita yang disetujui pengelola, dan tanggal kabar terbaru titik lama. */
  async fetchTitikDinamis() {
    if (!isSupabaseConfigured) return [];
    const { data, error } = await supabase.from('titik_rawan_dinamis').select(KOLOM_TITIK).limit(500);
    if (error) throw error;
    return data || [];
  },

  async fetchArchiveReports(days = 90) {
    const safeDays = Number.isFinite(Number(days)) && Number(days) >= 0 ? Math.floor(Number(days)) : 90;
    const cutoffIso =
      safeDays > 0
        ? new Date(Date.now() - safeDays * 24 * 3600 * 1000).toISOString()
        : null;

    if (isSupabaseConfigured) {
      const res = await fetch(`/api/archive?days=${safeDays}&limit=1000`);
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json?.ok) {
        throw new Error(json?.error || 'Gagal memuat arsip dari server.');
      }
      return Array.isArray(json.rows) ? json.rows : [];
    }
    const saved = safeGet(STORAGE_KEYS.REPORTS, null);
    const list = Array.isArray(saved) ? saved : getLocalMockReports();
    const filtered = list.filter(
      (r) =>
        (r.status === 'active' || r.status === 'receded') &&
        (!cutoffIso || new Date(r.created_at).getTime() >= new Date(cutoffIso).getTime())
    );
    return filtered.map((r) => ({
      created_at: r.created_at,
      expires_at: r.expires_at ?? null,
      location_name: r.location_name || '',
      latitude: Number.isFinite(Number(r.latitude)) ? Number(Number(r.latitude).toFixed(4)) : null,
      longitude: Number.isFinite(Number(r.longitude)) ? Number(Number(r.longitude).toFixed(4)) : null,
      severity: r.severity || '',
      water_depth_cm: r.water_depth_cm ?? null,
      depth_category: r.depth_category || '',
      status: r.status,
      is_verified: Boolean(r.is_verified),
      still_flooded_count: Number(r.still_flooded_count) || 0,
      receded_count: Number(r.receded_count) || 0,
      in_risk_zone: Boolean(r.in_risk_zone)
    }));
  },

  async fetchRiskLayers() {
    if (isSupabaseConfigured) {
      const { data, error } = await supabase
        .from('risk_layers')
        .select('*')
        .order('created_at', { ascending: false });
      if (error) throw error;
      return data || [];
    }
    const saved = safeGet(STORAGE_KEYS.RISK_LAYERS, null);
    return Array.isArray(saved) ? saved : [];
  },

  async uploadPhoto(blob, turnstileToken = '') {
    if (!blob) return null;
    if (isSupabaseConfigured) {
      const formData = new FormData();
      formData.append('file', blob, 'laporan.jpg');
      formData.append('device_token', getOrCreateDeviceToken());
      if (turnstileToken) formData.append('turnstile_token', turnstileToken);
      const res = await fetch('/api/upload-photo', {
        method: 'POST',
        body: formData
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json?.ok) {
        throw new Error(json?.error || 'Gagal mengunggah foto laporan.');
      }
      return { fileName: json.fileName || '', reportTicket: json.reportTicket || '' };
    }
    return null;
  },

  async createReport(payload) {
    const inRisk = Boolean(titikRawanTerdekat(payload.latitude, payload.longitude)?.dekat);
    const record = {
      location_name: payload.location_name,
      latitude: payload.latitude,
      longitude: payload.longitude,
      severity: payload.severity,
      water_depth_cm: payload.water_depth_cm,
      description: payload.description,
      photo_url: payload.photo_url || '',
      status: 'active',
      is_verified: false,
      still_flooded_count: 1,
      receded_count: 0,
      in_risk_zone: inRisk
    };

    if (isSupabaseConfigured) {
      const res = await fetch('/api/reports', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'create',
          device_token: getOrCreateDeviceToken(),
          location_name: payload.location_name,
          latitude: payload.latitude,
          longitude: payload.longitude,
          depth_category: payload.depth_category || 'tidak_tahu',
          description: payload.description || '',
          photo_file_name: payload.photo_file_name || '',
          report_ticket: payload.report_ticket || '',
          turnstile_token: payload.turnstile_token || ''
        })
      });
      const json = await res.json();
      if (!res.ok || !json?.ok) {
        throw new Error(json?.error || 'Gagal mengirim laporan ke server.');
      }
      return json.data;
    }

    const localRecord = {
      ...record,
      id: 'local-' + Date.now(),
      created_at: new Date().toISOString()
    };
    const current = await this.fetchReports();
    const updated = [localRecord, ...current];
    safeSet(STORAGE_KEYS.REPORTS, updated);
    return localRecord;
  },

  async voteReport(report, voteType, previousVote = null, turnstileToken = '') {
    if (previousVote === voteType) {
      return { updated: report, autoReceded: false };
    }
    let nextStill = report.still_flooded_count;
    let nextReceded = report.receded_count;
    if (previousVote === 'still') nextStill = Math.max(0, nextStill - 1);
    if (previousVote === 'receded') nextReceded = Math.max(0, nextReceded - 1);
    if (voteType === 'still') nextStill += 1;
    if (voteType === 'receded') nextReceded += 1;

    // B1: Dua konfirmasi 'Sudah surut' dari perangkat berbeda mengubah status menjadi surut
    const shouldRecede = nextReceded >= 2;
    const nextStatus = shouldRecede ? 'receded' : 'active';
    const extendedExpiresAt = voteType === 'still'
      ? new Date(Date.now() + 2 * 3600 * 1000).toISOString()
      : report.expires_at;

    if (isSupabaseConfigured) {
      const res = await fetch('/api/reports', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'vote',
          device_token: getOrCreateDeviceToken(),
          report_id: report.id,
          vote: voteType,
          turnstile_token: turnstileToken
        })
      });
      const json = await res.json();
      if (!res.ok || !json?.ok) {
        throw new Error(json?.error || 'Gagal menyimpan konfirmasi suara.');
      }
      return { updated: json.data, autoReceded: Boolean(json.autoReceded) };
    }

    const current = safeGet(STORAGE_KEYS.REPORTS, null) || getLocalMockReports();
    let updatedRow = null;
    const nextList = current.map((r) => {
      if (r.id !== report.id) return r;
      updatedRow = {
        ...r,
        still_flooded_count: nextStill,
        receded_count: nextReceded,
        status: nextStatus,
        expires_at: extendedExpiresAt
      };
      return updatedRow;
    });
    safeSet(STORAGE_KEYS.REPORTS, nextList);
    return { updated: updatedRow, autoReceded: shouldRecede && report.status !== 'receded' };
  },

  async flagReport(reportId, reason = 'Konten tidak pantas / laporan keliru', turnstileToken = '') {
    if (isSupabaseConfigured) {
      const res = await fetch('/api/reports', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'flag',
          device_token: getOrCreateDeviceToken(),
          report_id: reportId,
          reason,
          turnstile_token: turnstileToken
        })
      });
      const json = await res.json();
      if (!res.ok || !json?.ok) {
        throw new Error(json?.error || 'Gagal melaporkan konten.');
      }
      return json;
    }
    return { ok: true, message: 'Laporan konten dicatat (mode lokal).' };
  },

  async updateReport(id, patch) {
    if (isSupabaseConfigured) {
      const { data, error } = await supabase
        .from('flood_reports')
        .update(patch)
        .eq('id', id)
        .select(PUBLIC_REPORT_COLUMNS)
        .single();
      if (error) throw error;
      return data;
    }
    const current = await this.fetchReports();
    let updatedRow = null;
    const nextList = current.map((r) => {
      if (r.id !== id) return r;
      updatedRow = { ...r, ...patch };
      return updatedRow;
    });
    safeSet(STORAGE_KEYS.REPORTS, nextList);
    return updatedRow;
  },

  async fetchModerationQueue() {
    if (!isSupabaseConfigured || !supabase) return { flags: [], auditLogs: [], hidden: [], photos: [] };
    const { data: sessionData } = await supabase.auth.getSession();
    const token = sessionData?.session?.access_token;
    if (!token) return { flags: [], auditLogs: [], hidden: [], photos: [] };
    const res = await fetch('/api/admin-moderation', {
      method: 'GET',
      headers: { Authorization: `Bearer ${token}` }
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok || !json?.ok) throw new Error(json?.error || 'Gagal memuat antrean moderasi.');
    return {
      flags: json.flags || [],
      auditLogs: json.auditLogs || [],
      hidden: json.hidden || [],
      photos: json.photos || [],
      telegram: json.telegram || null
    };
  },

  /** 'telegram_link' mengembalikan tautan sekali pakai; 'telegram_unlink' memutus hubungan. */
  async aturTelegramPengelola(action) {
    return this.moderateReport('', action);
  },

  /** Semua tindakan pengelola lewat server supaya tercatat di admin_audit_logs. */
  async moderateReport(reportId, action, severity = '') {
    const { data: sessionData } = await supabase.auth.getSession();
    const token = sessionData?.session?.access_token;
    if (!token) throw new Error('Sesi pengelola tidak ditemukan.');
    const res = await fetch('/api/admin-moderation', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify({ report_id: reportId, action, severity })
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok || !json?.ok) throw new Error(json?.error || 'Gagal menjalankan tindakan moderasi.');
    return json;
  },

  async deleteReport(id) {
    if (isSupabaseConfigured) {
      const { error } = await supabase.from('flood_reports').delete().eq('id', id);
      if (error) throw error;
      return true;
    }
    const current = await this.fetchReports();
    safeSet(STORAGE_KEYS.REPORTS, current.filter((r) => r.id !== id));
    return true;
  },

  async addRiskLayer(layer) {
    if (isSupabaseConfigured) {
      const { data, error } = await supabase
        .from('risk_layers')
        .insert([{
          layer_name: layer.layer_name,
          risk_level: layer.risk_level,
          geojson_data: layer.geojson_data,
          is_active: true
        }])
        .select()
        .single();
      if (error) throw error;
      return data;
    }
    const current = await this.fetchRiskLayers();
    const localLayer = { ...layer, id: 'risk-' + Date.now(), is_active: true };
    safeSet(STORAGE_KEYS.RISK_LAYERS, [localLayer, ...current]);
    return localLayer;
  },

  async toggleRiskLayer(layer) {
    if (isSupabaseConfigured && !String(layer.id).startsWith('risk-')) {
      const { data, error } = await supabase
        .from('risk_layers')
        .update({ is_active: !layer.is_active })
        .eq('id', layer.id)
        .select()
        .single();
      if (error) throw error;
      return data;
    }
    const current = await this.fetchRiskLayers();
    const updated = current.map((l) => (l.id === layer.id ? { ...l, is_active: !l.is_active } : l));
    safeSet(STORAGE_KEYS.RISK_LAYERS, updated);
    return updated.find((l) => l.id === layer.id);
  },

  async deleteRiskLayer(id) {
    if (isSupabaseConfigured && !String(id).startsWith('risk-')) {
      const { error } = await supabase.from('risk_layers').delete().eq('id', id);
      if (error) throw error;
      return true;
    }
    const current = await this.fetchRiskLayers();
    safeSet(STORAGE_KEYS.RISK_LAYERS, current.filter((l) => l.id !== id));
    return true;
  },

  resetLocalSimulation() {
    safeSet(STORAGE_KEYS.REPORTS, getLocalMockReports());
    safeSet(STORAGE_KEYS.RISK_LAYERS, []);
    safeSet(STORAGE_KEYS.VOTES, {});
  },

  subscribeRealtime(onChange) {
    if (!isSupabaseConfigured) return () => {};
    const channel = supabase
      .channel('public:flood_reports')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'flood_reports' }, () => {
        onChange();
      })
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  },

  async signInAdmin(email, password) {
    if (isSupabaseConfigured) {
      const { data, error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) throw error;
      return data.session;
    }
    if (password === 'admin123') {
      return { user: { email: email || 'pengelola@lokal.test' } };
    }
    throw new Error('PIN salah. Gunakan PIN simulasi default: admin123');
  },

  async signOutAdmin() {
    if (isSupabaseConfigured) {
      await supabase.auth.signOut();
    }
  }
};
