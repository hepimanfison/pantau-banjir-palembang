import React, { useEffect, useRef, useState } from 'react';
import { X, Share2, Download, MessageCircle } from 'lucide-react';
import { buildWhatsAppShareUrl } from '../lib/geo';
import { classifyBmkgAlertRegion } from '../lib/bmkgRegion';

function wrapText(ctx, text, x, y, maxWidth, lineHeight, maxLines = 3) {
  const words = String(text || '').split(/\s+/);
  let line = '';
  let drawn = 0;
  let currY = y;
  for (let i = 0; i < words.length; i++) {
    const test = line ? `${line} ${words[i]}` : words[i];
    if (ctx.measureText(test).width > maxWidth && line) {
      drawn += 1;
      if (drawn >= maxLines) {
        ctx.fillText(line.slice(0, -1) + '…', x, currY);
        return currY + lineHeight;
      }
      ctx.fillText(line, x, currY);
      line = words[i];
      currY += lineHeight;
    } else {
      line = test;
    }
  }
  if (line) {
    ctx.fillText(line, x, currY);
    currY += lineHeight;
  }
  return currY;
}

function drawRoundedRect(ctx, x, y, w, h, r, fill, stroke) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 2;
    ctx.stroke();
  }
}

export default function ShareCardModal({
  isOpen,
  onClose,
  weather,
  weatherAlert,
  reports = [],
  onToast
}) {
  const canvasRef = useRef(null);
  const [previewUrl, setPreviewUrl] = useState('');

  useEffect(() => {
    if (!isOpen) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  const activeReports = reports.filter((r) => r.status === 'active');
  const verifiedCount = reports.filter((r) => r.is_verified).length;
  const nowStr = new Date().toLocaleString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Asia/Jakarta'
  }) + ' WIB';

  useEffect(() => {
    if (!isOpen) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const W = 1080;
    const H = 1350;
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');

    // Background gradient
    const bgGrad = ctx.createLinearGradient(0, 0, 0, H);
    bgGrad.addColorStop(0, '#0f172a');
    bgGrad.addColorStop(0.28, '#1e3a8a');
    bgGrad.addColorStop(0.281, '#f1f5f9');
    bgGrad.addColorStop(1, '#e2e8f0');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, W, H);

    // Header
    ctx.fillStyle = '#38bdf8';
    ctx.font = '700 26px Inter, system-ui, sans-serif';
    ctx.fillText('PEMANTAUAN GENANGAN WARGA', 64, 92);

    ctx.fillStyle = '#ffffff';
    ctx.font = '800 60px Inter, system-ui, sans-serif';
    ctx.fillText('Jingok', 64, 158);
    const jWidth = ctx.measureText('Jingok').width;
    ctx.fillStyle = '#38bdf8';
    ctx.fillText('Banyu', 64 + jWidth, 158);

    ctx.fillStyle = '#cbd5e1';
    ctx.font = '500 23px Inter, system-ui, sans-serif';
    ctx.fillText('Pantau Banjir Palembang • Proyek warga independen (bukan kanal resmi)', 64, 206);

    drawRoundedRect(ctx, 64, 238, 430, 52, 26, 'rgba(255,255,255,0.14)', 'rgba(255,255,255,0.28)');
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 24px Inter, system-ui, sans-serif';
    ctx.fillText(`Diperbarui: ${nowStr}`, 90, 273);

    // Card 1: Prakiraan Cuaca
    drawRoundedRect(ctx, 64, 336, 952, 220, 28, '#ffffff', '#cbd5e1');
    ctx.fillStyle = '#0284c7';
    ctx.font = '700 24px Inter, system-ui, sans-serif';
    ctx.fillText('PRAKIRAAN CUACA HARIAN (STANDAR BMKG)', 100, 386);

    ctx.fillStyle = '#0f172a';
    ctx.font = '800 42px Inter, system-ui, sans-serif';
    ctx.fillText(weatherAlert?.shortLabel || 'Data Cuaca', 100, 444);

    const rainDetail =
      weather?.source === 'live'
        ? `Total prakiraan hari ini: ~${weather.todayMm} mm${weather.rainWindow ? ` • Jendela hujan: ${weather.rainWindow.windowLabel} (puncak ~${weather.rainWindow.peakMm} mm/jam, ${weather.rainWindow.peakProb}%)` : ''}`
        : 'Data prakiraan cuaca sementara tidak tersedia.';
    ctx.fillStyle = '#475569';
    ctx.font = '500 25px Inter, system-ui, sans-serif';
    wrapText(ctx, rainDetail, 100, 492, 880, 34, 2);

    // Card 2: Peringatan Dini BMKG (hanya yang belum kedaluwarsa)
    const nowMs = Date.now();
    const bmkgList = (weather?.bmkgAlerts || []).filter((a) => {
      if (!a.expires) return true;
      const exp = Date.parse(a.expires);
      return !Number.isFinite(exp) || exp > nowMs;
    });
    const hasBmkg = bmkgList.length > 0;
    const regionInfo = classifyBmkgAlertRegion(bmkgList);
    const palembangHit = hasBmkg && regionInfo.tier === 'palembang';
    drawRoundedRect(
      ctx,
      64,
      584,
      952,
      195,
      28,
      palembangHit ? '#fef2f2' : hasBmkg ? '#fffbeb' : '#ffffff',
      palembangHit ? '#fca5a5' : hasBmkg ? '#fcd34d' : '#cbd5e1'
    );
    ctx.fillStyle = palembangHit ? '#b91c1c' : hasBmkg ? '#b45309' : '#0f766e';
    ctx.font = '800 23px Inter, system-ui, sans-serif';
    ctx.fillText(
      hasBmkg
        ? `PERINGATAN DINI BMKG — ${regionInfo.label.toUpperCase()}`
        : 'PERINGATAN DINI BMKG',
      100,
      628
    );

    ctx.fillStyle = '#1e293b';
    ctx.font = '700 26px Inter, system-ui, sans-serif';
    const primaryBmkg = bmkgList[0];
    const bmkgText = hasBmkg
      ? primaryBmkg.title || 'Peringatan dini cuaca aktif di Sumatera Selatan.'
      : 'Tidak ada peringatan dini BMKG aktif untuk Sumsel saat dicek.';
    wrapText(ctx, bmkgText, 100, 668, 880, 34, 2);

    if (hasBmkg) {
      let expStr = '';
      if (primaryBmkg.expires) {
        const expDate = new Date(primaryBmkg.expires);
        if (!Number.isNaN(expDate.getTime())) {
          const datePart = expDate.toLocaleDateString('id-ID', {
            timeZone: 'Asia/Jakarta',
            day: 'numeric',
            month: 'short'
          });
          const timePart = expDate
            .toLocaleTimeString('id-ID', {
              timeZone: 'Asia/Jakarta',
              hour: '2-digit',
              minute: '2-digit',
              hour12: false
            })
            .replace(':', '.');
          expStr = `${datePart}, ${timePart}`;
        }
      }
      const areaSnippet = primaryBmkg.areaDesc ? `Wilayah: ${primaryBmkg.areaDesc}` : '';
      const expiryLabel = expStr ? `Berlaku sampai ${expStr} WIB` : '';
      const metaLine = [expiryLabel, areaSnippet].filter(Boolean).join(' • ');
      if (metaLine) {
        ctx.fillStyle = palembangHit ? '#991b1b' : '#92400e';
        ctx.font = '600 21px Inter, system-ui, sans-serif';
        ctx.fillText(metaLine.length > 74 ? metaLine.slice(0, 73) + '…' : metaLine, 100, 756);
      }
    }

    // Card 3: Laporan Warga Aktif
    drawRoundedRect(ctx, 64, 808, 952, 345, 28, '#ffffff', '#cbd5e1');
    ctx.fillStyle = '#dc2626';
    ctx.font = '800 24px Inter, system-ui, sans-serif';
    ctx.fillText(
      `LAPORAN GENANGAN WARGA AKTIF (${activeReports.length} AKTIF • ${verifiedCount} DITINJAU)`,
      100,
      858
    );

    if (activeReports.length === 0) {
      ctx.fillStyle = '#334155';
      ctx.font = '600 28px Inter, system-ui, sans-serif';
      wrapText(
        ctx,
        'Belum ada laporan genangan aktif dalam 3 jam terakhir. Ini bukan jaminan jalan bebas banjir — tetap cek kondisi di lapangan.',
        100,
        926,
        880,
        42,
        3
      );
    } else {
      let rowY = 918;
      activeReports.slice(0, 3).forEach((rep, idx) => {
        ctx.fillStyle = '#0f172a';
        ctx.font = '700 28px Inter, system-ui, sans-serif';
        const title = `${idx + 1}. ${rep.location_name}`;
        ctx.fillText(title.length > 44 ? title.slice(0, 43) + '…' : title, 100, rowY);

        ctx.fillStyle = '#dc2626';
        ctx.font = '800 26px Inter, system-ui, sans-serif';
        ctx.fillText(`${rep.water_depth_cm || '?'} cm`, 870, rowY);
        rowY += 68;
      });
    }

    ctx.fillStyle = '#64748b';
    ctx.font = '500 22px Inter, system-ui, sans-serif';
    ctx.fillText('Jangan menerobos genangan dalam/berarus. Lapor cepat via Bot Telegram: /lapor', 100, 1122);

    // Footer
    drawRoundedRect(ctx, 64, 1184, 952, 116, 24, '#0f172a', null);
    ctx.fillStyle = '#38bdf8';
    ctx.font = '800 30px Inter, system-ui, sans-serif';
    ctx.fillText('pantau-banjir-palembang.pages.dev', 100, 1236);
    ctx.fillStyle = '#e2e8f0';
    ctx.font = '600 23px Inter, system-ui, sans-serif';
    ctx.fillText('Darurat 112 (Pemkot/BPBD)  •  Basarnas 115  •  Damkar 113', 100, 1276);

    setPreviewUrl(canvas.toDataURL('image/png'));
  }, [isOpen, weather, weatherAlert, reports]);

  const handleDownloadPng = () => {
    if (!previewUrl) return;
    const today = new Date().toISOString().slice(0, 10);
    const a = document.createElement('a');
    a.href = previewUrl;
    a.download = `pantau-banjir-palembang-${today}.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    onToast?.('Kartu ringkasan PNG berhasil diunduh! Siap dibagikan ke WA/IG.', 'success');
  };

  const handleNativeShare = async () => {
    const summaryText =
      `Info JingokBanyu — Pantau Banjir Palembang (${nowStr})\n` +
      `• Prakiraan cuaca: ${weatherAlert?.shortLabel || '-'}${weather?.todayMm != null ? ` (~${weather.todayMm} mm/hari)` : ''}\n` +
      `• Laporan warga aktif: ${activeReports.length}\n` +
      `Peta & lapor genangan: https://pantau-banjir-palembang.pages.dev\n` +
      `(Proyek warga independen, bukan kanal resmi Pemkot/BPBD/BMKG)`;

    try {
      if (navigator.share && canvasRef.current) {
        const blob = await new Promise((resolve) => canvasRef.current.toBlob(resolve, 'image/png'));
        const file = blob ? new File([blob], 'pantau-banjir-palembang.png', { type: 'image/png' }) : null;
        if (file && navigator.canShare && navigator.canShare({ files: [file] })) {
          await navigator.share({
            title: 'JingokBanyu — Pantau Banjir Palembang',
            text: summaryText,
            files: [file]
          });
          return;
        }
      }
    } catch {
      // Fallback ke WhatsApp link
    }
    window.open(buildWhatsAppShareUrl(summaryText), '_blank', 'noopener,noreferrer');
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg max-h-[92vh] flex flex-col border border-slate-200 overflow-hidden">
        <div className="px-5 py-3.5 bg-slate-900 text-white flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2">
            <Share2 className="w-4 h-4 text-cyan-300" />
            <div>
              <h2 className="text-sm font-bold leading-tight">Kartu Ringkasan Siap Share</h2>
              <p className="text-[11px] text-slate-300">Format 4:5 (PNG) untuk Grup WA, WA Status, atau IG</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup Kartu Share"
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg hover:bg-white/10 text-slate-300 hover:text-white transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 bg-slate-100 flex flex-col items-center gap-3">
          <canvas ref={canvasRef} className="hidden" />
          {previewUrl && (
            <img
              src={previewUrl}
              alt="Pratinjau kartu ringkasan Pantau Banjir Palembang"
              className="w-full max-w-[360px] rounded-xl shadow-lg border border-slate-200"
            />
          )}
        </div>

        <div className="p-4 border-t border-slate-200 bg-white grid grid-cols-2 gap-2.5 shrink-0">
          <button
            type="button"
            onClick={handleDownloadPng}
            className="min-h-[44px] py-2.5 px-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition"
          >
            <Download className="w-4 h-4" />
            Unduh PNG
          </button>
          <button
            type="button"
            onClick={handleNativeShare}
            className="min-h-[44px] py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition"
          >
            <MessageCircle className="w-4 h-4" />
            Bagikan ke WA
          </button>
        </div>
      </div>
    </div>
  );
}
