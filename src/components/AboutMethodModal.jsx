import React, { useEffect } from 'react';
import { X, Info, ShieldAlert, Database, HelpCircle, Lock, Phone } from 'lucide-react';

export default function AboutMethodModal({ isOpen, onClose }) {
  useEffect(() => {
    if (!isOpen) return undefined;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl max-h-[88vh] border border-slate-200 flex flex-col overflow-hidden">
        <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2">
            <Info className="w-5 h-5 text-cyan-400 shrink-0" />
            <div>
              <h2 className="text-sm sm:text-base font-bold">Tentang &amp; Metode</h2>
              <p className="text-[11px] text-slate-300">JingokBanyu — Pantau Banjir Palembang</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup halaman Tentang dan Metode"
            className="min-w-[44px] min-h-[44px] flex items-center justify-center p-1.5 rounded-lg hover:bg-white/15 text-slate-300 hover:text-white transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto custom-scrollbar space-y-5 text-xs text-slate-700 leading-relaxed">
          {/* Logo JingokBanyu */}
          <div className="flex justify-center py-1">
            <img
              src="/logo-jingokbanyu-full.png"
              alt="JingokBanyu — Pantau Banjir Palembang"
              className="h-24 sm:h-28 object-contain"
            />
          </div>

          {/* Status Independen */}
          <div className="bg-amber-50 border border-amber-200 rounded-xl p-3.5 flex items-start gap-2.5">
            <ShieldAlert className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold text-amber-950">Status Proyek Independen</p>
              <p className="text-amber-900 mt-0.5">
                Ini adalah <strong>proyek warga independen</strong> untuk membantu masyarakat memahami informasi publik terkait genangan di Kota Palembang. Situs ini <strong>bukan kanal resmi Pemerintah Kota Palembang, BPBD, atau BMKG</strong> dan bukan sistem peringatan dini resmi.
              </p>
            </div>
          </div>

          {/* Sumber Data */}
          <section className="space-y-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900 flex items-center gap-1.5">
              <Database className="w-4 h-4 text-blue-600" />
              Sumber Data &amp; Pembaruan
            </h3>
            <ul className="list-disc pl-5 space-y-1.5">
              <li>
                <strong>Prakiraan Cuaca (Open-Meteo):</strong> Menggunakan model prakiraan cuaca numerik untuk koordinat Palembang (bukan alat pengukur hujan fisik di jalan). Dianggap kedaluwarsa jika berumur lebih dari 180 menit.
              </li>
              <li>
                <strong>Peringatan Dini Cuaca (BMKG):</strong> Diambil dari feed resmi CAP Nowcast BMKG Sumatera Selatan melalui sinkronisasi berkala setiap 15 menit (cache server).
              </li>
              <li>
                <strong>Indikator Pasang Sungai Musi (Open-Meteo Marine):</strong> Estimasi tinggi muka air dihitung dari model pasang global Open-Meteo Marine API (<code>sea_level_height_msl</code>) di Muara Sungsang (<code>-2.15, 105.05</code>) dengan jeda perambatan pasang sekitar <strong>+4 jam</strong> menuju Kota Palembang. <em>Keterbatasan:</em> ketelitian model pasang global terbatas di wilayah pesisir/estuari dangkal dan belum terkalibrasi ke alat ukur fisik AWLR Boom Baru, sehingga ditampilkan sebagai perkiraan rentang jam.
              </li>
              <li>
<strong>Titik Rawan:</strong> Gabungan daftar prioritas Pemkot Palembang 2026 dan lokasi yang diberitakan tergenang sepanjang 2026 (tiap titik mencantumkan sumbernya). Berita media lokal diperiksa otomatis tiap 15 menit: tanggal kejadian terbaru di titik lama diperbarui otomatis, sedangkan titik baru ditambahkan setelah disetujui pengelola. Koordinat dari OpenStreetMap; di ruas jalan yang panjang, titiknya perkiraan. Daftar ini tidak lengkap: jalan yang tidak tercantum juga bisa banjir.
              </li>
              <li>
                <strong>Laporan Warga:</strong> Dikirim secara sukarela oleh pengguna. Ketidakhadiran laporan tidak berarti jalan bebas banjir.
              </li>
            </ul>
          </section>

          {/* Arti Warna & Cara Hitung */}
          <section className="space-y-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900 flex items-center gap-1.5">
              <HelpCircle className="w-4 h-4 text-blue-600" />
              Arti Warna, Label &amp; Keterbatasan
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div className="p-2.5 rounded-xl border border-emerald-200 bg-emerald-50/70">
                <span className="inline-block w-2.5 h-2.5 rounded-full bg-emerald-500 mr-1.5" />
                <strong>Belum ada indikasi:</strong> Prakiraan hujan di bawah 7 mm dalam 3 jam, untuk 6 jam ke depan. Bukan jaminan jalan bebas genangan.
              </div>
              <div className="p-2.5 rounded-xl border border-amber-200 bg-amber-50/70">
                <span className="inline-block w-2.5 h-2.5 rounded-full bg-amber-400 mr-1.5" />
                <strong>Potensi genangan:</strong> Prakiraan hujan &ge; 7 mm dalam 3 jam. Aturan yang sama dipakai notifikasi bot Telegram.
              </div>
              <div className="p-2.5 rounded-xl border border-red-200 bg-red-50/70">
                <span className="inline-block w-2.5 h-2.5 rounded-full bg-red-500 mr-1.5" />
                <strong>Potensi genangan tinggi:</strong> Hanya di Mode Simulasi, saat hujan simulasi melampaui ambang titik.
              </div>
              <div className="p-2.5 rounded-xl border border-slate-200 bg-slate-100">
                <span className="inline-block w-2.5 h-2.5 rounded-full bg-slate-500 mr-1.5" />
                <strong>Data tidak tersedia:</strong> API cuaca gagal dimuat atau data berumur &gt; 180 menit.
              </div>
            </div>
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-[11px] text-slate-700 space-y-1.5">
              <p>
                <strong>Seberapa akurat?</strong> Aturan 7 mm dalam 3 jam (prakiraan GFS, Open-Meteo) diuji ke 8 hari banjir yang diberitakan antara Des 2025 dan Des 2026: 5 tertangkap, 3 terlewat, dan peringatan menyala sekitar 40 hari setahun. Prakiraannya satu untuk seluruh kota, jadi semua titik berubah warna bersamaan. Laporan warga tetap sinyal yang lebih pasti.
              </p>
              <p>
                <strong>Rumus Ambang 1, 2, dan 3 Jam (Mode Simulasi):</strong> Ambang dasar (<code>ambang_1_jam</code>) berlaku untuk durasi 1 jam dan turun ~28% pada titik sensitif pasang Musi (misalnya Jl. Basuki Rahmat dari 25 mm menjadi 18 mm) saat <em>Sungai Musi Pasang</em> aktif. Untuk durasi <code>d</code> jam (1&ndash;3 jam), ambang akumulasi diskalakan dengan rumus <code>ambang_N_jam = bulat(ambang_1_jam &times; (1 + (d &minus; 1) &times; 0,6))</code> &mdash; yaitu <strong>1 jam = 1,0&times;</strong> (25 mm), <strong>2 jam = 1,6&times;</strong> (40 mm), dan <strong>3 jam = 2,2&times;</strong> (55 mm).
              </p>
            </div>

            <div className="pt-2 space-y-2">
              <p className="text-[11px] font-bold text-slate-800">
                Kategori Filter Laporan Warga (berdasarkan perkiraan kedalaman air):
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div className="p-2.5 rounded-xl border border-red-200 bg-red-50/60">
                  <span className="inline-block w-2.5 h-2.5 rounded-full bg-red-500 mr-1.5" />
                  <strong>Tinggi:</strong> Genangan sepaha atau lebih (sekitar 70 cm+).
                </div>
                <div className="p-2.5 rounded-xl border border-orange-200 bg-orange-50/60">
                  <span className="inline-block w-2.5 h-2.5 rounded-full bg-orange-500 mr-1.5" />
                  <strong>Sedang:</strong> Sebetis (~30 cm), selutut (~50 cm), atau kedalaman belum diketahui.
                </div>
                <div className="p-2.5 rounded-xl border border-amber-200 bg-amber-50/60">
                  <span className="inline-block w-2.5 h-2.5 rounded-full bg-amber-400 mr-1.5" />
                  <strong>Rendah:</strong> Genangan semata kaki (sekitar 10 cm).
                </div>
                <div className="p-2.5 rounded-xl border border-slate-200 bg-slate-100/80">
                  <span className="inline-block w-2.5 h-2.5 rounded-full bg-slate-400 mr-1.5" />
                  <strong>Sudah Surut:</strong> Dikonfirmasi surut oleh &ge; 2 warga atau ditandai surut oleh pengelola.
                </div>
              </div>
              <p className="text-[11px] text-slate-600">
                Laporan baru berlaku <strong>3 jam</strong> di peta utama, diperpanjang <strong>+2 jam</strong> tiap ada konfirmasi <em>Masih Banjir</em>, dan otomatis hilang dari peta utama setelah kedaluwarsa.
              </p>
            </div>
          </section>

          {/* Privasi & Kontak */}
          <section className="space-y-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900 flex items-center gap-1.5">
              <Lock className="w-4 h-4 text-blue-600" />
              Privasi &amp; Koreksi Data
            </h3>
            <p>
              Aplikasi ini tidak meminta nama, NIK, atau nomor telepon untuk mengirim laporan di web atau memakai fitur <em>Cek Sekitar Saya</em> (perhitungan jarak 2 km dilakukan langsung di browser Anda).
            </p>
            <p>
              <strong>Data Notifikasi &amp; Laporan Bot Telegram:</strong> Jika Anda mendaftar notifikasi Telegram, sistem menyimpan <code>telegram_chat_id</code>, nama depan akun Telegram, label lokasi, radius pantauan (1/2/5 km), dan koordinat yang dibulatkan sekitar ~100 m (bukan alamat rumah persis). Jika Anda mengirim laporan lewat <code>/lapor</code>, ID chat di-hash satu arah (HMAC-SHA256) hanya untuk batas anti-spam 5 laporan/jam. Anda dapat menghapus seluruh data langganan kapan saja dengan mengetik <code>/hapus_semua</code> di bot Telegram.
            </p>
            <p className="bg-slate-50 border border-slate-200 rounded-xl p-2.5">
              <strong>Kontak koreksi &amp; penghapusan laporan:</strong>{' '}
              <a
                href="mailto:admin.idemu@gmail.com"
                className="font-mono text-blue-700 hover:underline font-semibold"
              >
                admin.idemu@gmail.com
              </a>
            </p>
          </section>

          {/* Nomor Darurat */}
          <section className="space-y-1.5">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900 flex items-center gap-1.5">
              <Phone className="w-4 h-4 text-red-600" />
              Nomor Darurat
            </h3>
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-2.5 text-slate-700 space-y-1">
              <p>Dalam keadaan darurat, hubungi layanan resmi setempat:</p>
              <ul className="list-disc pl-5 space-y-0.5">
                <li>
                  <strong>Palembang Siaga (Terpadu Pemkot):</strong>{' '}
                  <a href="tel:112" className="text-blue-700 font-semibold hover:underline">112</a> (bebas pulsa)
                </li>
                <li>
                  <strong>Call Center BPBD Kota Palembang:</strong>{' '}
                  <a href="tel:082164473403" className="text-blue-700 font-semibold hover:underline">0821-6447-3403</a>
                </li>
                <li>
                  <strong>Basarnas / Evakuasi SAR:</strong>{' '}
                  <a href="tel:115" className="text-blue-700 font-semibold hover:underline">115</a> atau{' '}
                  <a href="tel:0711418351" className="text-blue-700 font-semibold hover:underline">(0711) 418351</a>
                </li>
                <li>
                  <strong>Damkar Kota Palembang:</strong>{' '}
                  <a href="tel:113" className="text-blue-700 font-semibold hover:underline">113</a> atau{' '}
                  <a href="tel:0711312011" className="text-blue-700 font-semibold hover:underline">(0711) 312011</a>
                </li>
              </ul>
              <p className="text-[11px] text-slate-500 pt-0.5">
                Dicek dari kanal resmi Pemkot Palembang &amp; Basarnas pada 16 Des 2026.
              </p>
            </div>
          </section>

          <section className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5">
            <h3 className="text-xs font-bold text-slate-900">Anti-spam, foto &amp; asisten AI</h3>
            <ul className="list-disc pl-5 space-y-1 text-xs text-slate-600 leading-relaxed">
              <li>Penanda perangkat dan alamat IP disimpan dalam bentuk hash (HMAC-SHA256) paling lama <strong>7 hari</strong> untuk membatasi spam, menentukan status surut (minimal 2 perangkat dan 2 jaringan berbeda), dan menghitung pelapor berbeda.</li>
              <li>Formulir memakai <strong>Cloudflare Turnstile</strong> untuk mencegah bot. Cloudflare memproses data browser dan alamat IP Anda saat verifikasi.</li>
              <li>Foto baru tampil ke publik setelah ditinjau pengelola. Untuk ditinjau, foto dan isi laporan dikirim ke akun Telegram pengelola. Data lokasi di dalam file foto dihapus saat diunggah.</li>
              <li>Jika Anda mengobrol dengan bot Telegram, <strong>teks pertanyaan Anda dikirim ke Google Gemini</strong> bersama data jarak laporan, peringatan BMKG, dan prakiraan cuaca kota. Nama, label lokasi, dan koordinat Anda tidak ikut dikirim. Jangan menulis data pribadi di pertanyaan.</li>
              <li>Notifikasi bahaya memakai template tetap tanpa AI, dan butuh minimal 3 pelapor dari 2 sumber berbeda.</li>
            </ul>
          </section>
        </div>

        <div className="px-5 py-3 border-t border-slate-100 bg-slate-50 flex justify-end shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition"
          >
            Tutup
          </button>
        </div>
      </div>
    </div>
  );
}
