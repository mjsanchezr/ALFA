/// <reference types="vitest/config" />
import path from 'node:path';
import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv } from 'vite';

// `npm run dev`       → /api apunta al backend local (http://localhost:3000)
// `npm run dev:mock`  → /api apunta al mock de Prism (http://localhost:4010), que no usa el prefijo /api
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const usarMock = mode === 'mock';
  const destino = usarMock
    ? (env.VITE_MOCK_URL ?? 'http://localhost:4010')
    : (env.VITE_API_URL ?? 'http://localhost:3000');

  return {
    plugins: [react()],
    resolve: {
      alias: { '@alfa/shared': path.resolve(__dirname, '../shared/src/index.ts') },
    },
    server: {
      port: 5173,
      proxy: {
        '/api': {
          target: destino,
          changeOrigin: true,
          rewrite: usarMock ? (p: string) => p.replace(/^\/api/, '') : undefined,
        },
      },
    },
    test: {
      environment: 'jsdom',
      globals: true,
      setupFiles: ['./src/test/setup.ts'],
      coverage: {
        include: ['src/**/*.{ts,tsx}'],
        exclude: ['src/main.tsx', 'src/test/**'],
        thresholds: { lines: 60, functions: 60, branches: 60, statements: 60 },
      },
    },
  };
});
