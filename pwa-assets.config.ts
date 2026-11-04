/**
 * Sinh toàn bộ icon PWA từ một ảnh nguồn duy nhất (`npm run icons`).
 *
 * Giữ cấu hình này trong repo thay vì commit icon "mồ côi": khi đổi logo chỉ
 * cần sửa `public/favicon.svg` rồi chạy lại, không phải tự xuất từng kích thước.
 *
 * Ảnh nguồn nằm trong `public/` vì generator ghi kết quả cạnh ảnh nguồn, và đó
 * đúng là nơi Vite phục vụ file tĩnh. Bản thân file SVG cũng được dùng luôn làm
 * favicon cho máy tính.
 */
import { defineConfig, minimal2023Preset } from '@vite-pwa/assets-generator/config';

export default defineConfig({
  preset: minimal2023Preset,
  images: ['public/favicon.svg'],
});
