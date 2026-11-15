import { defineConfig, devices } from '@playwright/test';

/**
 * Pruebas de punta a punta de ALFA: un navegador real recorre la aplicación con cada rol,
 * contra una API y una base de datos con los datos simulados de demostración.
 *
 *   E2E_BASE_URL   dónde está la web (por defecto, el servidor de desarrollo de Vite)
 *
 * En local: `npm run db:migrate && npm run datos:demo`, levanta la API y la web, y
 * `npm run e2e`. En el CI corre contra docker compose (http://localhost:8080).
 */
export default defineConfig({
  testDir: './e2e',
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: process.env.E2E_BASE_URL ?? 'http://127.0.0.1:5173',
    locale: 'es-VE',
    timezoneId: 'America/Caracas',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
});
