import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import {defineConfig, loadEnv} from 'vite';

export default defineConfig(({mode}) => {
  // Loaded only for API_PORT below (dev proxy target), which never reaches
  // the bundle.
  //
  // There used to be a `define` here inlining process.env.GEMINI_API_KEY —
  // AI Studio scaffolding, referenced by no code. With loadEnv's '' prefix
  // it read ALL environment variables, not just VITE_ ones, so a single
  // client line mentioning that name would have published a server secret
  // in the bundle. Removed rather than left as a loaded gun.
  const env = loadEnv(mode, '.', '');
  return {
    plugins: [react(), tailwindcss()],
    build: {
      rollupOptions: {
        output: {
          // Libraries in their own long-lived files: a deploy that changes
          // only Signal's code leaves these cached in every browser.
          manualChunks(id: string) {
            if (!id.includes('node_modules')) return undefined;
            if (/[\\/](react|react-dom|scheduler)[\\/]/.test(id)) return 'vendor-react';
            if (id.includes('@supabase')) return 'vendor-supabase';
            if (/[\\/](motion|framer-motion|motion-dom|motion-utils)[\\/]/.test(id)) return 'vendor-motion';
            if (/[\\/](recharts|d3-[a-z-]+|victory-vendor)[\\/]/.test(id)) return 'vendor-charts';
            if (id.includes('@sentry') || id.includes('posthog')) return 'vendor-observability';
            return undefined;
          },
        },
      },
    },
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modifyâfile watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      proxy: {
        '/api': {
          target: `http://localhost:${env.API_PORT || 3001}`,
          changeOrigin: true,
        },
      },
    },
  };
});
