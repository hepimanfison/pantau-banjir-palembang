import React, { useEffect, useRef, useState } from 'react';

const TURNSTILE_SITE_KEY = (import.meta.env.VITE_TURNSTILE_SITE_KEY || '').trim();
const SCRIPT_SRC = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';

export const isTurnstileEnabled = Boolean(TURNSTILE_SITE_KEY);

let scriptPromise = null;

function loadTurnstile() {
  if (window.turnstile) return Promise.resolve(window.turnstile);
  if (!scriptPromise) {
    scriptPromise = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = SCRIPT_SRC;
      script.async = true;
      script.onload = () => resolve(window.turnstile);
      script.onerror = () => {
        // Boleh dicoba lagi, misalnya setelah koneksi kembali
        script.remove();
        scriptPromise = null;
        reject(new Error('Turnstile gagal dimuat'));
      };
      document.head.appendChild(script);
    });
  }
  return scriptPromise;
}

export function preloadTurnstile() {
  if (TURNSTILE_SITE_KEY) loadTurnstile().catch(() => {});
}

/**
 * Token hanya berlaku sekali dan 5 menit. Naikkan resetKey setiap kali token sudah dipakai.
 */
export default function TurnstileWidget({ onToken, resetKey = 0, size = 'flexible' }) {
  const containerRef = useRef(null);
  const onTokenRef = useRef(onToken);
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    onTokenRef.current = onToken;
  }, [onToken]);

  useEffect(() => {
    if (!TURNSTILE_SITE_KEY) return undefined;
    let cancelled = false;
    let widgetId = null;
    setFailed(false);
    onTokenRef.current?.('');

    loadTurnstile()
      .then((turnstile) => {
        if (cancelled || !containerRef.current || !turnstile) return;
        widgetId = turnstile.render(containerRef.current, {
          sitekey: TURNSTILE_SITE_KEY,
          size,
          language: 'id',
          callback: (token) => onTokenRef.current?.(token || ''),
          'expired-callback': () => onTokenRef.current?.(''),
          'error-callback': () => {
            onTokenRef.current?.('');
            if (!cancelled) setFailed(true);
          }
        });
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });

    return () => {
      cancelled = true;
      if (widgetId != null) {
        try {
          window.turnstile?.remove(widgetId);
        } catch {
          // Widget sudah dilepas
        }
      }
    };
  }, [resetKey, retry, size]);

  if (!TURNSTILE_SITE_KEY) return null;

  return (
    <div className="my-1.5">
      <div ref={containerRef} />
      {failed && (
        <div role="alert" className="px-3 py-2 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-center justify-between gap-2">
          <span>Verifikasi anti-bot gagal dimuat. Periksa koneksi Anda.</span>
          <button type="button" onClick={() => setRetry((n) => n + 1)} className="font-bold underline min-h-[44px] px-2">
            Coba lagi
          </button>
        </div>
      )}
    </div>
  );
}
