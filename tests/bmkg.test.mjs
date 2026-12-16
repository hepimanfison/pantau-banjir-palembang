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

import {
  classifyBmkgAlertRegion,
  computePalembangIntersectionArea,
  BMKG_REGION_LABELS
} from '../src/lib/bmkgRegion.js';
import { HISTORICAL_HOTSPOTS } from '../src/lib/geo.js';

// Tes 4: Klasifikasi 3 label wilayah (Rambutan/Pemulutan = Sekitar, Ilir Barat I = Terdampak, Tulung Selapan = Sumsel lain)
const sekitarRes = classifyBmkgAlertRegion({
  title: 'Hujan Lebat Sumatera Selatan',
  areaDesc: 'Pemulutan, Rambutan, Jejawi'
});
assert.equal(sekitarRes.label, BMKG_REGION_LABELS.SEKITAR);
assert.equal(sekitarRes.affectsPalembang, false);

const palembangRes = classifyBmkgAlertRegion({
  title: 'Hujan Lebat Sumatera Selatan',
  areaDesc: 'Ilir Barat I, Sukarami'
});
assert.equal(palembangRes.label, BMKG_REGION_LABELS.PALEMBANG);
assert.equal(palembangRes.affectsPalembang, true);

const otherRes = classifyBmkgAlertRegion({
  title: 'Hujan Lebat Sumatera Selatan',
  areaDesc: 'Tulung Selapan, Sungai Menang'
});
assert.equal(otherRes.label, BMKG_REGION_LABELS.OTHER);
assert.equal(otherRes.affectsPalembang, false);

// Tes 5: Irisan AREA poligon vs bersentuhan di garis batas (edge-touching = area 0 = bukan terdampak)
const touchingSouthernBorderPoly = [
  [-3.0536, 104.7903],
  [-3.048, 104.728],
  [-3.120, 104.750]
];
const touchArea = computePalembangIntersectionArea(touchingSouthernBorderPoly);
assert.equal(touchArea, 0, 'Poligon yang hanya bersentuhan di garis batas harus memiliki luas irisan 0');

const touchAlertRes = classifyBmkgAlertRegion({
  title: 'Peringatan Pemulutan',
  areaDesc: 'Pemulutan',
  polygons: [touchingSouthernBorderPoly]
});
assert.equal(touchAlertRes.label, BMKG_REGION_LABELS.SEKITAR);
assert.equal(touchAlertRes.affectsPalembang, false);
assert.equal(touchAlertRes.mismatch, false);

// Poligon yang benar-benar beririsan ke dalam Palembang (Ilir Barat I) tanpa menyebut nama kecamatan -> log mismatch
let loggedMismatch = null;
const insideOverlapPoly = [
  [-2.97, 104.70],
  [-2.97, 104.74],
  [-3.00, 104.74],
  [-3.00, 104.70]
];
const overlapAlertRes = classifyBmkgAlertRegion(
  {
    title: 'Peringatan Area',
    areaDesc: 'Kabupaten Lain',
    polygons: [insideOverlapPoly]
  },
  {
    logger: (info) => {
      loggedMismatch = info;
    }
  }
);
assert.equal(overlapAlertRes.label, BMKG_REGION_LABELS.PALEMBANG);
assert.equal(overlapAlertRes.affectsPalembang, true);
assert.equal(overlapAlertRes.mismatch, true);
assert.ok(loggedMismatch !== null, 'Perbedaan hasil poligon vs kecamatan harus dicatat di log');

// Tes 6: Payload /api/bmkg untuk 12:10 WIB (Pemulutan, Rambutan, Jejawi) harus berlabel Sekitar Palembang
assert.equal(payload.alerts[0].region_label, BMKG_REGION_LABELS.SEKITAR);

// Tes 7: Saran rute berbahaya "Gunakan lajur tengah yang lebih tinggi" sudah dihapus
const dangerousRoute = HISTORICAL_HOTSPOTS.some((h) =>
  (h.altRoute || '').toLowerCase().includes('lajur tengah yang lebih tinggi')
);
assert.equal(dangerousRoute, false, 'Saran berbahaya lajur tengah tidak boleh ada lagi');

console.log('ALL EXTENDED BMKG + REGION + ROUTE TESTS PASSED (7/7)');

// Tes 8: Empat kasus klasifikasi wilayah BMKG yang diminta
const caseIlirBarat = classifyBmkgAlertRegion({ areaDesc: 'Ilir Barat I' });
assert.equal(caseIlirBarat.label, 'Palembang terdampak');

const caseBanyuasin = classifyBmkgAlertRegion({ areaDesc: 'Banyuasin I' });
assert.equal(caseBanyuasin.label, 'Sekitar Palembang');

const caseRambutan = classifyBmkgAlertRegion({ areaDesc: 'Rambutan' });
assert.equal(caseRambutan.label, 'Sekitar Palembang');

const caseTulungSelapan = classifyBmkgAlertRegion({ areaDesc: 'Tulung Selapan' });
assert.equal(caseTulungSelapan.label, 'Wilayah Sumsel lain');

const caseCombined = classifyBmkgAlertRegion({ areaDesc: 'Ilir Barat I, Banyuasin I' });
assert.equal(caseCombined.label, 'Palembang terdampak');

console.log('ALL 4 EXPLICIT BMKG REGION CASES PASSED (Ilir Barat I, Banyuasin I/Rambutan, Tulung Selapan, Ilir Barat I + Banyuasin I)');
