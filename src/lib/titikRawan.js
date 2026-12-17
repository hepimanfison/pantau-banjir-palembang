/**
 * Titik rawan genangan Kota Palembang (ditinjau 16 Des 2026).
 *
 * Syarat masuk: ada di daftar prioritas Pemkot Palembang 2026, ATAU diberitakan tergenang pada 2026
 * dan namanya bisa dipastikan letaknya. Koordinat dari OpenStreetMap; untuk ruas jalan yang panjang,
 * titik adalah perkiraan di ruas tersebut, bukan titik genangan persis.
 *
 * thresholdMm hanya dipakai Mode Simulasi (perkiraan pengembang, belum divalidasi).
 * Saran jalan alternatif hanya diisi bila jalan tujuannya tidak ikut diberitakan banjir.
 */
const PEMKOT = {
  media: 'Daftar 12 titik genangan Pemkot Palembang',
  tanggal: '2026-09-23',
  url: 'https://mediakampung.com/pemerintahan/meka-20260923142212/pemkot-palembang-fokus-tangani-12-titik-genangan-di-jalan-protokol-dengan-infrastruktur-dan-pompa-portabel/'
};
const DETIK_4DES = { media: 'detikcom', tanggal: '2026-12-04', url: 'https://www.detik.com/sumbagsel/berita/d-8782709/hujan-deras-wilayah-langganan-banjir-di-palembang-terendam' };
const DETIK_26NOV = { media: 'detikcom', tanggal: '2026-11-26', url: 'https://www.detik.com/sumbagsel/berita/d-8770457/genangan-air-di-simpang-polda-palembang-picu-kemacetan-parah' };
const IDN_26NOV = { media: 'IDN Times', tanggal: '2026-11-26', url: 'https://sumsel.idntimes.com/news/sumatra-selatan/banjir-palembang-belum-surut-wali-kota-minta-warga-jaga-lingkungan-00-dvg48-1cdknp' };
const BISNIS_26NOV = { media: 'Bisnis.com', tanggal: '2026-11-26', url: 'https://sumatra.bisnis.com/read/20261126/533/2024607/jalan-protokol-dan-permukiman-di-palembang-kebanjiran-dampak-hujan-semalaman' };
const BPBD_26NOV = { media: 'Pendataan BPBD Sumsel (Media Kompeten)', tanggal: '2026-11-26', url: 'https://www.mediakompeten.co.id/bpbd-sumsel-tangani-genangan-palembang' };
const PU_26NOV = { media: 'Laporan Kementerian PU (Koran Jakarta)', tanggal: '2026-11-26', url: 'https://koran-jakarta.com/2026-11-27/palembang-terkepung-genangan-60-cm-pu-turun-tangan-sedot-manual' };
const TEROPONG_25NOV = { media: 'Teropong Indonesia News', tanggal: '2026-11-25', url: 'https://www.teropongindonesianews.com/2026/11/27/hujan-deras-sebabkan-genangan-di-sejumlah-titik-kota-palembang/' };
const SUMEKS_26NOV = { media: 'Sumeks', tanggal: '2026-11-26', url: 'https://sumeks.disway.id/headline/read/802409/underpas-simpang-patal-palembang-ditutup-tergenang-air-pompa-otomatis-mati' };
const VETERAN_26NOV = { media: 'Media Kompeten', tanggal: '2026-11-26', url: 'https://www.mediakompeten.co.id/banjir-macet-jalan-palembang' };
const DETIK_5MEI = { media: 'detikcom', tanggal: '2026-05-05', url: 'https://www.detik.com/sumbagsel/berita/d-8475941/palembang-diguyur-hujan-deras-kawasan-sukabangun-terendam-banjir' };

const TANPA_SEBAB = 'Penyebab spesifik belum disebutkan di berita.';
// Rata-rata ambang titik lama; hanya untuk simulasi
const AMBANG_SIMULASI_UMUM = 37;
const titik = (t) => ({ thresholdMm: AMBANG_SIMULASI_UMUM, tidalSensitive: false, cause: TANPA_SEBAB, estDepthCm: null, altRoute: null, ...t });

export const TANGGAL_TINJAU_TITIK = '16 Des 2026';

const TITIK_AWAL = [
  // --- Diberitakan banjir 4 Desember 2026 ---
  titik({ id: 'hs-angkatan-66', name: 'Jl. Angkatan 66 & Jl. Jambu', subDas: 'Kec. Kemuning', lat: -2.9472, lng: 104.7526, estDepthCm: 'lutut hingga pinggang orang dewasa', sumber: DETIK_4DES }),
  titik({ id: 'hs-pipa-reja', name: 'Jl. Pipa Reja', subDas: 'Kec. Kemuning', lat: -2.9446, lng: 104.7507, cause: 'Luapan sungai kecil di akses jalan.', sumber: DETIK_4DES }),
  titik({ id: 'hs-seduduk-putih', name: 'Jl. Seduduk Putih (belakang PTC)', subDas: 'Kec. Ilir Timur II', lat: -2.9476, lng: 104.7642, estDepthCm: 'hingga paha orang dewasa', cause: 'Luapan kolam retensi di belakang PTC.', sumber: DETIK_4DES }),
  titik({ id: 'hs-sekip', sitajirCctv: 'Jl. Ampibi (Pasar Amphibi)', name: 'Kawasan Sekip & Jl. Ampibi', subDas: 'Sub-DAS Bendung', lat: -2.9558, lng: 104.7543, thresholdMm: 30, tidalSensitive: true, estDepthCm: 'lutut hingga pinggang orang dewasa', cause: 'Limpasan Sungai Bendung saat debit hujan tinggi bersamaan pasang Musi.', altRoute: 'Pantau ketinggian air di jembatan Sekip sebelum melintas.', sumber: DETIK_4DES }),
  // --- Diberitakan banjir 25-26 November 2026 ---
  titik({ id: 'hs-simpang-polda', sitajirCctv: 'KR. Polda', name: 'Simpang Polda – Jl. Demang Lebar Daun (UIGM)', subDas: 'Sub-DAS Bendung', lat: -2.96075, lng: 104.73825, thresholdMm: 30, estDepthCm: 'hingga 50 cm', cause: 'Penyempitan aliran pada crossdrain bawah flyover & gangguan drainase simpang.', sumber: DETIK_26NOV }),
  titik({ id: 'hs-basuki-rahmat', name: 'Jl. Basuki Rahmat (depan Bank Sinarmas)', subDas: 'Sub-DAS Bendung', lat: -2.9577, lng: 104.7418, thresholdMm: 25, tidalSensitive: true, cause: 'Cekungan rendah & dipengaruhi langsung pasang air Sungai Musi.', sumber: DETIK_26NOV }),
  titik({ id: 'hs-underpass-patal', name: 'Underpass Simpang Patal', subDas: 'Kec. Ilir Timur II', lat: -2.9502, lng: 104.7683, cause: 'Pompa otomatis underpass tidak berfungsi; jalan ditutup total.', altRoute: 'Saat underpass ditutup, ikuti arahan petugas lewat jalan atas.', sumber: SUMEKS_26NOV }),
  titik({ id: 'hs-simanjuntak', name: 'Jl. Letnan Simanjuntak', subDas: 'Kec. Kemuning', lat: -2.9618, lng: 104.7434, estDepthCm: 'sekitar lutut orang dewasa', sumber: BISNIS_26NOV }),
  titik({ id: 'hs-angkatan-45', name: 'Jl. Angkatan 45', subDas: 'Kec. Ilir Barat I', lat: -2.9728, lng: 104.7399, sumber: IDN_26NOV }),
  titik({ id: 'hs-pom-ix', name: 'Jl. POM IX', subDas: 'Kec. Ilir Barat I', lat: -2.9787, lng: 104.7430, sumber: IDN_26NOV }),
  titik({ id: 'hs-rivai-angkatan45', name: 'Simpang Lima DPRD – Jl. Kapten A. Rivai', subDas: 'Sub-DAS Sekanak', lat: -2.9799, lng: 104.7457, thresholdMm: 38, cause: 'Kapasitas saluran & dimensi outlet crossdrain kecil saat debit puncak.', sumber: BISNIS_26NOV }),
  titik({ id: 'hs-kasnariansyah', name: 'Jl. Letnan Kasnariansyah (belakang RS Sriwijaya)', subDas: 'Kec. Alang-Alang Lebar', lat: -2.9591, lng: 104.7335, sumber: BPBD_26NOV }),
  titik({ id: 'hs-kambang-iwak', name: 'Kawasan Kambang Iwak Besak (Jl. Tasik)', subDas: 'Sub-DAS Sekanak', lat: -2.9903, lng: 104.7465, thresholdMm: 45, cause: 'Tingginya sedimentasi pada badan air kolam retensi Kambang Iwak.', altRoute: 'Gunakan sisi luar Jl. Merdeka saat air kolam meluap.', sumber: BPBD_26NOV }),
  titik({ id: 'hs-salim-batubara', name: 'Jl. Mayor Salim Batubara', subDas: 'Kec. Kemuning', lat: -2.9653, lng: 104.7579, sumber: PU_26NOV }),
  titik({ id: 'hs-burlian-palimo', name: 'Jl. Kol. H. Burlian (Palimo – RSUD Siti Fatimah)', subDas: 'Sub-DAS Lambidaro', lat: -2.9485, lng: 104.7327, thresholdMm: 40, cause: 'Sedimentasi tinggi dan penumpukan sampah pada saluran crossdrain.', altRoute: 'Gunakan jalur alternatif Jl. Soekarno-Hatta.', sumber: DETIK_26NOV }),
  titik({ id: 'hs-burlian-da', name: 'Jl. Kol. H. Burlian (depan Darma Agung)', subDas: 'Kec. Sukarami', lat: -2.9396, lng: 104.7221, estDepthCm: 'sekitar 10–30 cm', sumber: TEROPONG_25NOV }),
  titik({ id: 'hs-burlian-damri', name: 'Jl. Kol. H. Burlian KM 9 (depan Damri)', subDas: 'Kec. Alang-Alang Lebar', lat: -2.9281, lng: 104.7157, estDepthCm: 'sekitar 10–30 cm', cause: 'Sedimentasi dan sampah pada crossdrain.', sumber: TEROPONG_25NOV }),
  titik({ id: 'hs-veteran', name: 'Jl. Veteran', subDas: 'Kec. Ilir Timur I & II', lat: -2.9759, lng: 104.7600, sumber: VETERAN_26NOV }),
  // --- Diberitakan banjir lebih awal pada 2026 ---
  titik({ id: 'hs-sukabangun', name: 'Kawasan Sukabangun', subDas: 'Kec. Sukarami', lat: -2.9418, lng: 104.7378, estDepthCm: 'sekitar lutut orang dewasa', sumber: DETIK_5MEI }),
  // --- Daftar prioritas Pemkot Palembang 2026 ---
  titik({ id: 'hs-siti-khodijah', sitajirCctv: 'KR. Siti Khodijah', name: 'Jl. Demang Lebar Daun (RS Islam Siti Khadijah)', subDas: 'Sub-DAS Lambidaro', lat: -2.9726, lng: 104.7321, thresholdMm: 32, tidalSensitive: true, cause: 'Sedimentasi outlet kolam retensi, pengaruh pasang sungai & penyempitan sempadan.', sumber: PEMKOT }),
  titik({ id: 'hs-smkn-2', name: 'Jl. Demang Lebar Daun (SMKN 2 Palembang)', subDas: 'Kec. Ilir Barat I', lat: -2.9664, lng: 104.7350, sumber: PEMKOT }),
  titik({ id: 'hs-mayor-ruslan', sitajirCctv: 'Jl. Dr. M. Isa dan Jl. Mayor Ruslan (SimpangTiga)', name: 'Jl. Mayor Ruslan (Kolam IBA)', subDas: 'Sub-DAS Bendung', lat: -2.9647, lng: 104.7664, thresholdMm: 35, cause: 'Sedimentasi saluran dan penyempitan aliran (bottleneck) menuju Kolam IBA.', sumber: PEMKOT }),
  titik({ id: 'hs-bay-salim', name: 'Jl. Bay Salim', subDas: 'Kec. Ilir Timur I', lat: -2.9701, lng: 104.7588, cause: 'Sedimentasi saluran dan penyempitan aliran.', sumber: PEMKOT }),
  titik({ id: 'hs-ra-rozak', sitajirCctv: 'Jl. Residen Abdul Rozak (Simpang Celentang)', name: 'Jl. Residen Abdul Rozak (SMA Kumbang)', subDas: 'Sub-DAS Buah', lat: -2.9493, lng: 104.7752, thresholdMm: 42, tidalSensitive: true, cause: 'Kapasitas drainase kawasan timur & perlambatan aliran saat pasang Sungai Musi.', sumber: PEMKOT }),
  titik({ id: 'hs-asrama-haji', name: 'Kawasan Asrama Haji (Jl. Letjen Harun Sohar)', subDas: 'Sub-DAS Lambidaro / Talang Jambe', lat: -2.9196, lng: 104.7118, thresholdMm: 42, cause: 'Penyempitan aliran (bottleneck) pada pintu masuk saluran utama.', altRoute: 'Gunakan akses Jl. Bypass Alang-Alang Lebar.', sumber: PEMKOT }),
  // --- Titik lama situs yang belum ditemukan beritanya pada 2026 ---
  titik({ id: 'hs-parameswara', name: 'Jl. Demang Lebar Daun (Simpang Parameswara)', subDas: 'Sub-DAS Lambidaro', lat: -2.9926, lng: 104.7268, thresholdMm: 48, cause: 'Luapan saluran drainase sisi barat menuju kawasan Bukit Lama.', sumber: null })
];

/**
 * Daftar yang dipakai peta, bot, dan cek rute: 26 titik awal + titik dari berita yang disetujui pengelola.
 * Isinya diganti di tempat oleh gabungTitik(), jadi semua pemakai melihat daftar yang sama.
 */
export const HISTORICAL_HOTSPOTS = [...TITIK_AWAL];

const angkaSah = (v, min, max) => typeof v === 'number' && v >= min && v <= max;

export function gabungTitik(baris = []) {
  const sah = (Array.isArray(baris) ? baris : []).filter((b) => b?.id && b.media && /^\d{4}-\d{2}-\d{2}$/.test(b.tanggal || ''));
  const sumber = (b) => ({ media: b.media, tanggal: b.tanggal, url: /^https:\/\//.test(b.url || '') ? b.url : null, sifat: b.sifat });
  const kabar = new Map(sah.filter((b) => b.jenis === 'kabar').map((b) => [b.id, b]));
  const awal = TITIK_AWAL.map((t) => {
    const k = kabar.get(t.id);
    if (!k || (t.sumber && t.sumber.tanggal >= k.tanggal)) return t;
    return { ...t, sumber: sumber(k), estDepthCm: k.kedalaman || t.estDepthCm };
  });
  const baru = sah
    .filter((b) => b.jenis === 'baru' && b.nama && angkaSah(b.latitude, -3.2, -2.8) && angkaSah(b.longitude, 104.5, 105))
    .map((b) => titik({
      id: b.id, name: b.nama, subDas: 'Kota Palembang', lat: b.latitude, lng: b.longitude,
      estDepthCm: b.kedalaman || null, sumber: sumber(b), dinamis: true
    }));
  HISTORICAL_HOTSPOTS.splice(0, HISTORICAL_HOTSPOTS.length, ...awal, ...baru);
  return HISTORICAL_HOTSPOTS;
}

export const KOLOM_TITIK = 'id,jenis,nama,latitude,longitude,kedalaman,sifat,media,url,tanggal';
const SIMPAN_MS = 5 * 60 * 1000;
let dimuatPada = 0;
export const lupakanTitik = () => { dimuatPada = 0; gabungTitik([]); };

/** Server: muat titik dari database, paling sering tiap 5 menit. Kalau gagal, daftar terakhir tetap dipakai. */
export async function muatTitikRawan(env, rest, paksa = false) {
  if (!paksa && Math.abs(Date.now() - dimuatPada) < SIMPAN_MS) return;
  try {
    gabungTitik(await rest(env, `titik_rawan_dinamis?aktif=eq.true&select=${KOLOM_TITIK}&limit=500`));
    dimuatPada = Date.now();
  } catch (err) {
    console.error('Titik dari database gagal dimuat:', err?.message);
  }
}

const BULAN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
export function teksSumber(hs) {
  if (!hs.sumber) return 'Daftar lama situs, belum ada berita 2026 yang ditemukan';
  const [y, m, d] = hs.sumber.tanggal.split('-').map(Number);
  const tanggal = `${d} ${BULAN[m - 1]} ${y}`;
  if (hs.sumber.sifat === 'warga') return `Sering dilaporkan warga, terakhir ${tanggal}`;
  if (hs.sumber.sifat === 'daftar') return `Disebut di daftar lokasi rawan ${tanggal} (${hs.sumber.media})`;
  return hs.sumber === PEMKOT ? `Prioritas Pemkot Palembang (${tanggal})` : `Diberitakan tergenang ${tanggal} (${hs.sumber.media})`;
}
