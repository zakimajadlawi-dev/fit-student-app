// מריץ את השרת ואת הממשק מקומית ובודק את כל הזרימה בדפדפן.
// דורש E2E_DATABASE_URL: מסד נתונים לבדיקות (לא פרודקשן).
import { defineConfig, devices } from '@playwright/test';

const db = process.env.E2E_DATABASE_URL;
if (!db) throw new Error('חסר E2E_DATABASE_URL (מסד נתונים לבדיקות)');

const API = 'http://localhost:4100';
const WEB = 'http://localhost:4173';

export default defineConfig({
  testDir: './tests',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [['list']],
  use: { baseURL: WEB, locale: 'he-IL', trace: 'off', screenshot: 'only-on-failure' },
  projects: [
    { name: 'mobile', use: { ...devices['Pixel 7'] } },
    { name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 860 } } },
  ],
  webServer: [
    {
      command: 'npm run migrate && node src/server.js',
      cwd: '../backend',
      url: `${API}/api/health`,
      env: { DATABASE_URL: db, PORT: '4100', CORS_ORIGINS: WEB, RATE_LIMIT_PER_MINUTE: '5000' },
      reuseExistingServer: false,
      timeout: 60_000,
    },
    {
      command: 'npx vite build && npx vite preview --port 4173 --strictPort',
      cwd: '../frontend',
      url: WEB,
      env: { VITE_API_URL: API },
      reuseExistingServer: false,
      timeout: 120_000,
    },
  ],
});
