/**
 * Dồn bản build vào `.vercel/output` theo Build Output API của Vercel, để deploy
 * được bằng `vercel deploy --prebuilt`.
 *
 * Vì sao cần: trên Windows, khi Vercel CLI tự chạy bước build cục bộ, nó gọi
 * shell qua `cmd.exe` và việc này có thể thất bại với `spawn cmd.exe ENOENT`.
 * Build bằng npm rồi đưa kết quả cho Vercel thì bỏ qua hẳn bước đó.
 *
 * Deploy qua tích hợp Git không cần tới script này — khi ấy Vercel build trên
 * máy Linux của họ và `vercel.json` được áp dụng như thường.
 */

import { cp, mkdir, rm, writeFile } from 'node:fs/promises';

const OUTPUT = '.vercel/output';

/**
 * Header cho bản prebuilt.
 *
 * Phải khai lại ở đây vì `vercel.json` không được đọc ở chế độ `--prebuilt`;
 * `config.json` là nơi duy nhất có hiệu lực. Giữ hai chỗ khớp nhau là việc thủ
 * công, nhưng cái giá đó nhỏ hơn việc service worker bị cache sai.
 */
const config = {
  version: 3,
  routes: [
    {
      // Service worker bị cache lâu nghĩa là người dùng mắc mãi ở bản app cũ.
      src: '^/(sw\\.js|registerSW\\.js|manifest\\.webmanifest)$',
      headers: { 'cache-control': 'public, max-age=0, must-revalidate' },
      continue: true,
    },
    {
      // Tên file có mã băm nên nội dung không bao giờ đổi.
      src: '^/assets/(.*)$',
      headers: { 'cache-control': 'public, max-age=31536000, immutable' },
      continue: true,
    },
    { handle: 'filesystem' },
  ],
};

await rm(OUTPUT, { recursive: true, force: true });
await mkdir(`${OUTPUT}/static`, { recursive: true });
await cp('dist', `${OUTPUT}/static`, { recursive: true });
await writeFile(`${OUTPUT}/config.json`, `${JSON.stringify(config, null, 2)}\n`, 'utf8');

console.log(`Đã dồn bản build vào ${OUTPUT}/`);
