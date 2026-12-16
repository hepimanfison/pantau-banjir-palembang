import assert from 'node:assert/strict';
import { buildAlertsPayloadFromRss, evaluateCachedAlertsSnapshot } from '../functions/api/bmkg.js';

const NOW_12_42_WIB = Date.parse('2026-12-16T12:42:00+07:00');

const EXPIRED_LINK = 'https://www.bmkg.go.id/alerts/nowcast/id/sumsel_1230';
const ACTIVE_LINK = 'https://www.bmkg.go.id/alerts/nowcast/id/sumsel_1500';

const SAMPLE_RSS = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0">
  <channel>
    <title>BMKG Peringatan Dini Cuaca</title>
    <item>
      <title>Peringatan Dini Cuaca Sumatera Selatan (Kedaluwarsa)</title>
      <description>Hujan sedang-lebat hingga 12.30 WIB</description>
      <link>${EXPIRED_LINK}</link>
      <pubDate>Wed, 16 Dec 2026 10:15:00 +0700</pubDate>
    </item>
    <item>
      <title>Peringatan Dini Cuaca Provinsi Lain</title>
      <description>Hujan lebat di Jawa Barat</description>
      <link>https://www.bmkg.go.id/alerts/nowcast/id/jabar_1500</link>
      <pubDate>Wed, 16 Dec 2026 12:15:00 +0700</pubDate>
    </item>
    <item>
      <title>Hujan Lebat disertai Petir di Sumatera Selatan</title>
      <description>Hujan lebat di sebagian wilayah Sumatera Selatan</description>
      <link>${ACTIVE_LINK}</link>
      <pubDate>Wed, 16 Dec 2026 12:10:00 +0700</pubDate>
    </item>
  </channel>
</rss>`;

const DETAIL_MAP = {
  [EXPIRED_LINK]: `<?xml version="1.0" encoding="UTF-8"?>
<alert xmlns="urn:oasis:names:tc:emergency:cap:1.2">
  <msgType>Alert</msgType>
  <info>
    <headline>Peringatan Dini Cuaca Sumatera Selatan Lama</headline>
    <description>Berakhir pukul 12:30 WIB</description>
    <effective>2026-12-16T10:30:00+07:00</effective>
    <expires>2026-12-16T12:30:00+07:00</expires>
    <area><areaDesc>Ogan Ilir, OKI</areaDesc></area>
  </info>
</alert>`,
  [ACTIVE_LINK]: `<?xml version="1.0" encoding="UTF-8"?>
<alert xmlns="urn:oasis:names:tc:emergency:cap:1.2">
  <msgType>Alert</msgType>
  <info>
    <headline>Hujan Lebat disertai Petir di Sumatera Selatan</headline>
    <description>Berpotensi hujan lebat disertai petir di Pemulutan, Rambutan, dan Jejawi.</description>
    <effective>2026-12-16T12:30:00+07:00</effective>
    <expires>2026-12-16T15:00:00+07:00</expires>
    <web>https://nowcasting.bmkg.go.id/infografis/CSS/2026/12/16/infografis.jpg</web>
    <area><areaDesc>Pemulutan, Rambutan, Jejawi</areaDesc></area>
  </info>
</alert>`
};

// Tes 1: Dua peringatan Sumsel (1 kedaluwarsa 12:30, 1 aktif 12:30-15:00) pada pukul 12:42 WIB
const payload = await buildAlertsPayloadFromRss(SAMPLE_RSS, DETAIL_MAP, 'BMKG CAP Nowcast (Test)', NOW_12_42_WIB);
assert.equal(payload.ok, true);
assert.equal(payload.status, 'ok');
assert.equal(payload.is_stale, false);
assert.equal(payload.active_count, 1, 'Harus menyisakan tepat 1 peringatan aktif dan membuang yang kedaluwarsa');
assert.equal(payload.palembang_affected_count, 0, 'Pemulutan/Rambutan/Jejawi bukan Kota Palembang');
assert.equal(payload.alerts[0].expires, '2026-12-16T15:00:00+07:00');
assert.equal(payload.alerts[0].affects_palembang, false);
assert.ok(payload.source_url.includes('bmkg.go.id'));

// Tes 2: Cache lama (> 25 menit) dengan alert yang sudah kedaluwarsa harus berstatus 'stale', bukan 'empty'
const staleRow = {
  fetched_at: new Date(NOW_12_42_WIB - 32 * 60 * 1000).toISOString(),
  payload: {
    ok: true,
    alerts: [
      {
        title: 'Peringatan Lama',
        expires: '2026-12-16T12:30:00+07:00',
        affects_palembang: false
      }
    ]
  }
};
const staleEval = evaluateCachedAlertsSnapshot(staleRow, NOW_12_42_WIB);
assert.equal(staleEval.active_count, 0);
assert.equal(staleEval.is_stale, true);
assert.equal(staleEval.status, 'stale', 'Cache > 25 menit yang kosong tidak boleh melapor empty');

// Tes 3: Cache segar (<= 25 menit) dengan 0 peringatan aktif berstatus 'empty'
const freshEmptyRow = {
  fetched_at: new Date(NOW_12_42_WIB - 10 * 60 * 1000).toISOString(),
  payload: { ok: true, alerts: [] }
};
const freshEval = evaluateCachedAlertsSnapshot(freshEmptyRow, NOW_12_42_WIB);
assert.equal(freshEval.is_stale, false);
assert.equal(freshEval.status, 'empty');

console.log('ALL BMKG TESTS PASSED (3/3): expired=dropped, active=kept, stale!=empty');
