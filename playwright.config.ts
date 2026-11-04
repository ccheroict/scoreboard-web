/**
 * Cấu hình test đầu-cuối.
 *
 * Chạy trên bản build thật (`vite preview`) chứ không phải dev server, vì service
 * worker bị tắt ở chế độ dev — mà khả năng chạy offline lại là thứ cần kiểm nhất.
 *
 * Thiết bị mô phỏng là điện thoại, không phải desktop: app này gần như chỉ được
 * dùng trên browser điện thoại.
 */

import { defineConfig, devices } from '@playwright/test';

const PORT = 4173;
const BASE_URL = `http://localhost:${PORT}`;

export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: 1,
  reporter: process.env.CI ? 'github' : 'list',

  use: {
    baseURL: BASE_URL,
    trace: 'retain-on-failure',
    locale: 'vi-VN',
    timezoneId: 'Asia/Ho_Chi_Minh',
  },

  projects: [
    {
      name: 'android',
      use: { ...devices['Pixel 7'] },
    },
  ],

  webServer: {
    command: `npm run build && npx vite preview --port ${PORT} --strictPort`,
    url: BASE_URL,
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
  },
});
