import React, { useState } from 'react';
import { X, Send, Trash2 } from 'lucide-react';
import TurnstileWidget from './TurnstileWidget';
import { formatCacheTimestamp } from '../lib/offlineCache';

/**
 * Laporan offline dikirim satu per satu: token Turnstile hanya berlaku sekali, dan warga
 * perlu memastikan lokasi masih banjir karena waktu laporan dihitung sejak dikirim.
 */
export default function OfflineQueueModal({ isOpen, queue, isOnline, requireVerification, onSendItem, onRemoveItem, onClose }) {
  const [token, setToken] = useState('');
  const [resetKey, setResetKey] = useState(0);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');

  if (!isOpen || queue.length === 0) return null;

  const item = queue[queue.length - 1]; // Yang paling lama lebih dulu
  const blocked = !isOnline || sending || (requireVerification && !token);

  const handleSend = async () => {
    setSending(true);
    setError('');
    try {
      await onSendItem(item, token);
    } catch (err) {
      setError(err?.message || 'Gagal mengirim laporan.');
    } finally {
      setToken('');
      setResetKey((k) => k + 1);
      setSending(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4">
      <div role="dialog" aria-modal="true" aria-label="Kirim laporan tersimpan" className="bg-white rounded-2xl shadow-2xl w-full max-w-md max-h-[92vh] overflow-y-auto border border-slate-200 p-5 space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-slate-900">Kirim laporan tersimpan</h2>
            <p className="text-[11px] text-slate-500">{queue.length} laporan belum terkirim</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Tutup laporan tersimpan" className="p-2 rounded-lg hover:bg-slate-100 text-slate-500 min-w-[44px] min-h-[44px] flex items-center justify-center">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-3 rounded-xl border border-amber-300 bg-amber-50 space-y-1">
          <p className="text-xs font-bold text-slate-900">{item.location_name}</p>
          <p className="text-[11px] text-slate-600">{item.description}</p>
          <p className="text-[11px] text-amber-900">Dicatat {formatCacheTimestamp(item.queuedAt)}</p>
        </div>
        <p className="text-xs text-slate-700">
          Kirim hanya jika lokasi ini <strong>masih banjir</strong>. Laporan akan tampil sebagai kondisi sekarang. Jika sudah surut, hapus saja.
        </p>

        {requireVerification && isOnline && <TurnstileWidget resetKey={resetKey} onToken={setToken} />}
        {!isOnline && <p className="text-xs font-semibold text-amber-800">Anda masih offline. Laporan tetap tersimpan.</p>}
        {error && (
          <p role="alert" className="px-3 py-2.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-semibold">{error}</p>
        )}

        <div className="flex items-center justify-end gap-2">
          <button type="button" onClick={() => onRemoveItem(item.localId)} disabled={sending} className="px-3 min-h-[44px] rounded-xl text-xs font-semibold text-red-700 hover:bg-red-50 inline-flex items-center gap-1.5">
            <Trash2 className="w-3.5 h-3.5" />
            Hapus
          </button>
          <button type="button" onClick={handleSend} disabled={blocked} className="px-4 min-h-[44px] rounded-xl text-xs font-bold bg-blue-600 hover:bg-blue-700 text-white inline-flex items-center gap-1.5 disabled:opacity-60">
            <Send className="w-3.5 h-3.5" />
            {sending ? 'Mengirim...' : 'Masih banjir, kirim'}
          </button>
        </div>
      </div>
    </div>
  );
}
