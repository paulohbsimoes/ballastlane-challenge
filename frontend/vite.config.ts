import { loadEnv } from 'vite';
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const authProxyTarget = env.VITE_DEV_AUTH_PROXY_TARGET || 'http://localhost:5101';
  const watchlistProxyTarget = env.VITE_DEV_WATCHLIST_PROXY_TARGET || 'http://localhost:5269';

  return {
    plugins: [react(), tailwindcss()],
    server: {
      port: 5173,
      proxy: {
        '/api/auth': {
          target: authProxyTarget,
          changeOrigin: true,
        },
        '/api/watchlist': {
          target: watchlistProxyTarget,
          changeOrigin: true,
        },
        '/api/movies': {
          target: watchlistProxyTarget,
          changeOrigin: true,
        },
      },
    },
    test: {
      environment: 'jsdom',
      globals: true,
      setupFiles: './src/test/setup.ts',
      css: false,
      clearMocks: true,
    },
  };
});
