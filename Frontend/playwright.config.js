// End-to-end tests (Stage 15): the real frontend, API, OCR worker and a throwaway
// PostgreSQL database (gabay_e2e, recreated on every run). Run with: npm run e2e
import { defineConfig, devices } from '@playwright/test'

const isWindows = process.platform === 'win32'
const python = process.env.PYTHON ?? (isWindows ? '.venv\\Scripts\\python.exe' : 'python')
const API = 'http://localhost:8001'
const APP = 'http://localhost:5174'

export default defineConfig({
  testDir: './e2e',
  timeout: 180_000,
  expect: { timeout: 20_000 },
  fullyParallel: false,
  workers: 1, // one shared database
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: APP,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    acceptDownloads: true,
    actionTimeout: 20_000,
    navigationTimeout: 30_000,
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: [
    {
      // Recreates gabay_e2e, creates the test users, indexes the goal bank, then serves the
      // API with the OCR worker in a background thread. The DB password stays in Python.
      command: `${python} -m app.scripts.e2e_server`,
      cwd: '../Backend',
      url: `${API}/api/health`,
      timeout: 300_000,
      reuseExistingServer: false,
      stdout: 'pipe',
    },
    {
      command: 'npm run dev -- --port 5174 --strictPort',
      url: APP,
      timeout: 120_000,
      reuseExistingServer: false,
      env: { VITE_API_BASE_URL: `${API}/api` },
    },
  ],
})
