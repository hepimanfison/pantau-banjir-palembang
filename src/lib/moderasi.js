/**
 * Moderasi laporan (server). Dipakai bersama oleh panel pengelola dan tombol di Telegram,
 * supaya aturan dan catatan lognya sama.
 */
import { hmacSha256Hex } from './serverSecurity.js';
import { angkaMm, ambilNilaiHujan, titikRawanTerdekat } from './potensiBanjir.js';

export const AKSI_MODERASI = ['hide', 'unhide', 'verify', 'unverify', 'recede', 'set_severity', 'delete'];

export const PUBLIC_REPORT_COLUMNS = [
  'id', 'created_at', 'expires_at', 'location_name', 'latitude', 'longitude',
  'severity', 'water_depth_cm', 'depth_category', 'description', 'photo_url',
  'status', 'is_verified', 'still_flooded_count', 'receded_count', 'in_risk_zone', 'pendukung'
].join(',');

const RADIUS_DUKUNGAN_KM = 0.2;
const JENDELA_DUKUNGAN_MS = 60 * 60 * 1000;
const BATAS_TELEGRAM_MS = 8000;
export const KODE_HUBUNG_MS = 10 * 60 * 1000;

export function publicPhotoUrl(env, fileName) {
  const baseUrl = env.SUPABASE_URL || env.VITE_SUPABASE_URL;
  return `${baseUrl}/storage/v1/object/public/report-photos/${encodeURIComponent(fileName)}`;
}

async function fotoLaporan(env, rest, reportId) {
  const rows = await rest(env, `uploaded_photos?used_by_report_id=eq.${encodeURIComponent(reportId)}&select=file_name&limit=1`);
  return rows?.[0]?.file_name ? publicPhotoUrl(env, rows[0].file_name) : '';
}

/** Jalankan satu tindakan lalu catat di admin_audit_logs. Mengembalikan null jika laporan tidak ada. */
export async function moderasiLaporan(env, rest, { reportId, action, severity = '', actorId, lewat = '' }) {
  const id = encodeURIComponent(reportId);
  let hasil = null;
  if (action === 'delete') {
    await rest(env, `flood_reports?id=eq.${id}`, { method: 'DELETE' });
  } else {
    const patch = {
      hide: { status: 'hidden' },
      unhide: { status: 'active' },
      // Foto hanya dipublikasikan bersama tinjauan pengelola
      unverify: { is_verified: false, photo_url: '' },
      recede: { status: 'receded' },
      set_severity: { status: 'active', severity },
      verify: { is_verified: true }
    }[action];
    if (action === 'verify') {
      const foto = await fotoLaporan(env, rest, reportId);
      if (foto) patch.photo_url = foto;
    }
    const rows = await rest(env, `flood_reports?id=eq.${id}&select=${PUBLIC_REPORT_COLUMNS}`, {
      method: 'PATCH',
      prefer: 'return=representation',
      body: patch
    });
    hasil = rows?.[0] || null;
    if (!hasil) return null;
  }
  await rest(env, 'admin_audit_logs', {
    method: 'POST',
    body: { actor_id: actorId, action: `report_${action}${lewat}`, target_table: 'flood_reports', target_id: reportId }
  });
  return hasil || { id: reportId };
}

// ---------------------------------------------------------------------------
// Dukungan otomatis: warga lain yang melaporkan atau mengonfirmasi genangan yang sama
// ---------------------------------------------------------------------------

function jarakKm(a, b) {
  const rad = Math.PI / 180;
  const h =
    Math.sin(((b.latitude - a.latitude) * rad) / 2) ** 2 +
    Math.cos(a.latitude * rad) * Math.cos(b.latitude * rad) * Math.sin(((b.longitude - a.longitude) * rad) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}

/**
 * Hitung pendukung satu laporan. Yang dihitung hanya sumber dengan perangkat DAN jaringan berbeda,
 * dari pelapor maupun dari sesama pendukung, supaya satu orang tidak bisa menaikkan labelnya sendiri.
 */
export function hitungPendukung(laporan, sekitar = [], suara = []) {
  const perangkat = new Set([laporan.reporter_hash]);
  const jaringan = new Set([laporan.ip_hash]);
  const calon = [
    ...sekitar.filter((r) =>
      r.id !== laporan.id &&
      Math.abs(Date.parse(r.created_at) - Date.parse(laporan.created_at)) <= JENDELA_DUKUNGAN_MS &&
      jarakKm(laporan, r) <= RADIUS_DUKUNGAN_KM
    ).map((r) => [r.reporter_hash, r.ip_hash]),
    ...suara.filter((v) => v.vote === 'still' && v.report_id === laporan.id).map((v) => [v.actor_hash, v.ip_hash])
  ];
  let jumlah = 0;
  for (const [p, j] of calon) {
    if (!p || !j || perangkat.has(p) || jaringan.has(j)) continue;
    perangkat.add(p);
    jaringan.add(j);
    jumlah += 1;
  }
  return jumlah;
}

/** Perbarui kolom pendukung pada laporan ini dan laporan di sekitarnya. Mengembalikan jumlah untuk laporan ini. */
export async function perbaruiPendukung(env, rest, reportId) {
  const sejak = new Date(Date.now() - 13 * 60 * 60 * 1000).toISOString();
  const semua = (await rest(
    env,
    `flood_reports?status=eq.active&created_at=gte.${encodeURIComponent(sejak)}&select=id,latitude,longitude,created_at,reporter_hash,ip_hash,pendukung&order=created_at.desc&limit=300`
  )) || [];
  const ini = semua.find((r) => r.id === reportId);
  if (!ini) return 0;
  const terdampak = semua.filter((r) => jarakKm(ini, r) <= RADIUS_DUKUNGAN_KM);
  const suara = (await rest(
    env,
    `flood_report_votes?report_id=in.(${terdampak.map((r) => r.id).join(',')})&select=report_id,actor_hash,ip_hash,vote`
  )) || [];
  let jumlahIni = 0;
  for (const r of terdampak) {
    const jumlah = hitungPendukung(r, terdampak, suara);
    if (r.id === reportId) jumlahIni = jumlah;
    if (jumlah !== r.pendukung) {
      await rest(env, `flood_reports?id=eq.${encodeURIComponent(r.id)}`, { method: 'PATCH', body: { pendukung: jumlah } });
    }
  }
  return jumlahIni;
}

// ---------------------------------------------------------------------------
// Telegram pengelola
// ---------------------------------------------------------------------------

export async function telegram(env, method, payload) {
  const res = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/${method}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(BATAS_TELEGRAM_MS)
  });
  const json = await res.json().catch(() => ({}));
  return { ok: res.ok && json.ok !== false, result: json.result, error: json.description };
}

export const jamWib = (d = new Date()) =>
  `${d.toLocaleTimeString('id-ID', { timeZone: 'Asia/Jakarta', hour: '2-digit', minute: '2-digit' })} WIB`;

/** Tombol mengikuti keadaan laporan saat ini, jadi pengelola selalu bisa membatalkan. */
export function tombolModerasi(laporan, adaFoto) {
  const t = (text, aksi) => ({ text, callback_data: `adm:${aksi}:${laporan.id}` });
  if (laporan.status === 'hidden') return { inline_keyboard: [[t('↩️ Tampilkan laporan lagi', 'unhide')]] };
  const baris = [];
  if (adaFoto) {
    baris.push(laporan.is_verified
      ? [t('↩️ Tarik foto', 'unverify')]
      : [t('✅ Tampilkan foto', 'verify'), t('🚫 Tahan foto', 'tahan')]);
  }
  baris.push(adaFoto ? [t('🗑️ Sembunyikan laporan', 'hide')] : [t('🗑️ Sembunyikan', 'hide'), t('👍 Biarkan', 'biarkan')]);
  return { inline_keyboard: baris };
}

const KEDALAMAN = {
  mata_kaki: 'semata kaki (~10 cm)', betis: 'sebetis (~30 cm)', lutut: 'selutut (~50 cm)',
  paha_lebih: 'sepaha atau lebih', tidak_tahu: 'tidak tahu'
};

function teksLaporan(judul, laporan, tambahan) {
  return [
    judul,
    `📍 ${laporan.location_name}`,
    `💧 Tinggi air: ${KEDALAMAN[laporan.depth_category] || 'tidak tahu'}`,
    `🕒 Dikirim ${jamWib(new Date(laporan.created_at))}`,
    laporan.description ? `📝 ${String(laporan.description).slice(0, 300)}` : '',
    ...tambahan
  ].filter(Boolean).join('\n');
}

export async function kirimKePengelola(env, rest, { teks, foto, tombol }) {
  if (!env.TELEGRAM_BOT_TOKEN) return 0;
  const tujuan = (await rest(env, 'admin_telegram_links?chat_id=not.is.null&select=chat_id')) || [];
  let terkirim = 0;
  for (const { chat_id } of tujuan) {
    try {
      let hasil = { ok: false };
      if (foto) hasil = await telegram(env, 'sendPhoto', { chat_id, photo: foto, caption: teks, reply_markup: tombol });
      if (!hasil.ok) {
        hasil = await telegram(env, 'sendMessage', {
          chat_id,
          text: foto ? `${teks}\n\nFoto gagal dimuat di Telegram. Lihat: ${foto}` : teks,
          reply_markup: tombol
        });
      }
      if (hasil.ok) terkirim += 1;
      else console.error('Pesan pengelola ditolak Telegram:', hasil.error);
    } catch (err) {
      console.error('Pesan pengelola gagal:', err?.name);
    }
  }
  return terkirim;
}

/** Laporan berfoto: minta keputusan pengelola. Laporannya sendiri sudah tampil di peta. */
export async function mintaTinjauanFoto(env, rest, laporan, fileName) {
  const pendukung = laporan.pendukung || 0;
  const titik = titikRawanTerdekat(laporan.latitude, laporan.longitude);
  const hujan = await ambilNilaiHujan();
  const bukti = [
    pendukung ? `${pendukung} warga lain mendukung` : '',
    titik?.dekat ? `dekat titik rawan ${titik.name}` : '',
    hujan?.potensi ? `prakiraan hujan ~${angkaMm(hujan.mm)} mm dalam 3 jam` : ''
  ].filter(Boolean);
  return kirimKePengelola(env, rest, {
    teks: teksLaporan('📷 Laporan berfoto menunggu tinjauan', laporan, [
      `🔎 Bukti pendukung: ${bukti.length ? bukti.join('; ') : 'belum ada'}`,
      '\nLaporan sudah tampil di peta, fotonya belum. Cek wajah dan pelat nomor sebelum menampilkan.'
    ]),
    foto: publicPhotoUrl(env, fileName),
    tombol: tombolModerasi(laporan, true)
  });
}

/** Aduan warga atas isi laporan. Hanya aduan pertama yang dikirim supaya tidak membanjiri pengelola. */
export async function kabarkanAduan(env, rest, laporan, alasan) {
  return kirimKePengelola(env, rest, {
    teks: teksLaporan('🚩 Ada warga mengadukan laporan ini', laporan, [`Alasan: ${alasan}`]),
    tombol: tombolModerasi(laporan, Boolean(laporan.photo_url))
  });
}

const rahasia = (env) => env.REPORT_HASH_SECRET || env.SUPABASE_SERVICE_ROLE_KEY;

/** Panel pengelola: buat tautan sekali pakai untuk menghubungkan akun Telegram. */
export async function buatTautanHubung(env, rest, userId) {
  if (!env.TELEGRAM_BOT_TOKEN) throw new Error('Bot Telegram belum dikonfigurasi di server.');
  const bot = await telegram(env, 'getMe', {});
  if (!bot.ok || !bot.result?.username) throw new Error('Bot Telegram tidak bisa dihubungi. Coba lagi.');
  const kode = Array.from(crypto.getRandomValues(new Uint8Array(24))).map((x) => x.toString(16).padStart(2, '0')).join('');
  await rest(env, 'admin_telegram_links?on_conflict=user_id', {
    method: 'POST',
    prefer: 'resolution=merge-duplicates',
    body: {
      user_id: userId,
      code_hash: await hmacSha256Hex(rahasia(env), `adm:${kode}`),
      code_expires_at: new Date(Date.now() + KODE_HUBUNG_MS).toISOString()
    }
  });
  return `https://t.me/${bot.result.username}?start=adm_${kode}`;
}

/** Bot: pakai kode dari tautan. Satu UPDATE atomik, jadi kode tidak bisa dipakai dua kali. */
export async function hubungkanPengelola(env, rest, { kode, chatId, firstName }) {
  if (!/^[a-f0-9]{48}$/.test(kode)) return false;
  const hash = await hmacSha256Hex(rahasia(env), `adm:${kode}`);
  const sah = `code_hash=eq.${hash}&code_expires_at=gt.${encodeURIComponent(new Date().toISOString())}`;
  const pemilik = (await rest(env, `admin_telegram_links?${sah}&select=user_id`)) || [];
  if (pemilik.length !== 1) return false;
  // Satu akun Telegram hanya untuk satu pengelola; lepaskan hubungan lamanya dulu
  await rest(env, `admin_telegram_links?chat_id=eq.${chatId}`, { method: 'PATCH', body: { chat_id: null } });
  const rows = await rest(env, `admin_telegram_links?${sah}&select=user_id`, {
    method: 'PATCH',
    prefer: 'return=representation',
    body: { chat_id: chatId, first_name: firstName, code_hash: null, code_expires_at: null, linked_at: new Date().toISOString() }
  });
  return rows?.length === 1;
}

const STATUS = {
  verify: '✅ Foto ditampilkan', tahan: '🚫 Foto ditahan', unverify: '↩️ Foto ditarik',
  hide: '🗑️ Laporan disembunyikan', unhide: '↩️ Laporan ditampilkan lagi', biarkan: '👍 Laporan dibiarkan'
};
const PEMISAH = '\n\n———\n';

/** Bot: ketukan tombol pengelola. Akun yang mengetuk wajib akun yang terhubung. */
export async function tanganiTombolPengelola(env, rest, cq) {
  const jawab = (text, show_alert = false) =>
    telegram(env, 'answerCallbackQuery', { callback_query_id: cq.id, text, show_alert });
  const [, aksi, reportId] = String(cq.data).match(/^adm:(\w+):([\w-]{1,40})$/) || [];
  const chat = cq.message?.chat?.id;
  const pengirim = cq.from?.id;
  const link = pengirim && pengirim === chat
    ? (await rest(env, `admin_telegram_links?chat_id=eq.${Number(pengirim)}&select=user_id`))?.[0]
    : null;
  if (!link || !STATUS[aksi]) {
    await jawab('Akun Telegram ini tidak terhubung sebagai pengelola.', true);
    return;
  }

  let laporan;
  if (aksi === 'tahan' || aksi === 'biarkan') {
    laporan = (await rest(env, `flood_reports?id=eq.${encodeURIComponent(reportId)}&select=${PUBLIC_REPORT_COLUMNS}`))?.[0];
  } else {
    laporan = await moderasiLaporan(env, rest, { reportId, action: aksi, actorId: link.user_id, lewat: '_telegram' });
  }
  if (!laporan) {
    await jawab('Laporan ini sudah dihapus.', true);
    return;
  }

  await jawab(STATUS[aksi]);
  const lama = cq.message.caption ?? cq.message.text ?? '';
  const teks = `${lama.split(PEMISAH)[0]}${PEMISAH}${STATUS[aksi]}, ${jamWib()}`;
  const adaFoto = Boolean(await fotoLaporan(env, rest, reportId));
  const dasar = { chat_id: chat, message_id: cq.message.message_id, reply_markup: tombolModerasi(laporan, adaFoto) };
  if (cq.message.photo) await telegram(env, 'editMessageCaption', { ...dasar, caption: teks });
  else await telegram(env, 'editMessageText', { ...dasar, text: teks });
}
