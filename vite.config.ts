/**
 * Cấu hình Vite + Vitest cho app tính điểm.
 *
 * Ba điểm đáng chú ý:
 * - `VitePWA`: app shell được precache nên mở được khi hoàn toàn không có mạng
 *   (N2). Dữ liệu ván chơi nằm trong IndexedDB, không phải cache HTTP, nên
 *   không liên quan tới Workbox.
 * - `base: './'` để bundle chạy được cả khi deploy vào thư mục con
 *   (ví dụ GitHub Pages `/<repo>/`).
 * - Phần `test` chạy trong jsdom; các test thuần (domain) không cần DOM nhưng
 *   dùng chung một môi trường cho đơn giản.
 */

import { fileURLToPath, URL } from 'node:url';
import { defineConfig } from 'vitest/config';
import vue from '@vitejs/plugin-vue';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  base: './',
  plugins: [
    vue(),
    tailwindcss(),
    VitePWA({
      // `prompt` chứ không phải `autoUpdate`: tự tải lại trang khi có bản mới
      // sẽ xoá sạch những gì đang nhập nếu đúng lúc trọng tài đang ghi điểm
      // giữa vòng. Người dùng tự chọn thời điểm cập nhật.
      registerType: 'prompt',
      includeAssets: ['favicon.ico', 'apple-touch-icon-180x180.png', 'maskable-icon-512x512.png'],
      manifest: {
        name: 'Sổ Điểm — Tính điểm trò chơi',
        short_name: 'Sổ Điểm',
        description:
          'Ghi và tính điểm các trò chơi nhiều người: điểm âm/dương, kiểm tra tổng điểm mỗi vòng, quy đổi tiền.',
        lang: 'vi',
        dir: 'ltr',
        theme_color: '#b5122f',
        background_color: '#fffaf9',
        display: 'standalone',
        orientation: 'portrait',
        start_url: './',
        scope: './',
        categories: ['utilities', 'games'],
        icons: [
          { src: 'pwa-64x64.png', sizes: '64x64', type: 'image/png' },
          { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png' },
          {
            src: 'maskable-icon-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,ico,png,svg,woff2}'],
        // Mọi đường dẫn không khớp file nào đều trả về index.html, để deep link
        // (ví dụ /game/abc) vẫn mở được khi offline.
        navigateFallback: 'index.html',
        cleanupOutdatedCaches: true,
        // Nắm quyền điều khiển trang ngay ở lần cài đầu tiên, thay vì chờ lần
        // tải sau. Kịch bản cần điều này: mở app ở nhà có wifi rồi mang ra chỗ
        // không có mạng mà chưa tải lại trang lần nào.
        clientsClaim: true,
        // Nhưng bản *cập nhật* vẫn phải chờ người dùng đồng ý — xem `UpdatePrompt`.
        skipWaiting: false,
      },
      devOptions: {
        // Tắt service worker khi `npm run dev` để không phải xoá cache liên tục.
        enabled: false,
      },
    }),
  ],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
      // Module ảo của vite-plugin-pwa chỉ tồn tại khi dev/build, nên khi chạy
      // test phải trỏ sang một bản thay thế — nếu không, mọi test có dựng `App`
      // đều chết ở bước import.
      ...(process.env.VITEST
        ? {
            'virtual:pwa-register/vue': fileURLToPath(
              new URL('./tests/unit/stubs/pwaRegister.ts', import.meta.url),
            ),
          }
        : {}),
    },
  },
  test: {
    environment: 'jsdom',
    include: ['tests/unit/**/*.spec.ts'],
    globals: false,
    setupFiles: ['tests/unit/setup.ts'],
    /**
     * Nới hạn giờ mỗi test lên 20 giây (mặc định của Vitest là 5).
     *
     * Vài test chờ những việc có hoãn thật, ví dụ lưu nháp vòng điểm hoãn 400ms
     * rồi ghi xuống IndexedDB. Khi nhiều worker chạy song song, timer trong môi
     * trường giả lập bị trễ hơn hẳn và những test đó chập chờn — pass khi chạy
     * riêng, fail khi chạy cả bộ.
     *
     * Hạn giờ này phải *lớn hơn* ngưỡng chờ trong `waitFor` (8 giây), nếu không
     * Vitest sẽ cắt test trước khi `waitFor` kịp báo lỗi kèm mô tả việc đang
     * chờ — và khi đó thông báo chỉ còn là "Test timed out", không nói được gì.
     */
    testTimeout: 20_000,
  },
});
