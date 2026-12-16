import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ command, mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_');
  if (command === 'build' && !(env.VITE_TURNSTILE_SITE_KEY || '').trim()) {
    throw new Error(
      'VITE_TURNSTILE_SITE_KEY kosong. Tanpa kunci ini semua laporan warga akan ditolak server. ' +
        'Isi di Cloudflare Pages > Settings > Environment variables, lalu deploy ulang.'
    );
  }
  // Secret key Turnstile (35 karakter) lebih panjang dari site key (24). Jangan sampai ikut terbit.
  if (command === 'build' && (env.VITE_TURNSTILE_SITE_KEY || '').trim().length > 30) {
    throw new Error('VITE_TURNSTILE_SITE_KEY tampaknya berisi SECRET key. Tukar dengan site key, lalu deploy ulang.');
  }
  return {
    plugins: [react()],
    build: { outDir: 'dist', sourcemap: false }
  };
});
