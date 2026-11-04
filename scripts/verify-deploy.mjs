/**
 * Kiểm tra một bản deploy thật.
 *
 * Khác với test đầu-cuối (chạy trên server cục bộ), script này mở đúng URL đã
 * deploy để xác nhận những thứ chỉ đúng/sai trên hosting thật: service worker có
 * đăng ký được trên HTTPS, manifest tải được, và app vẫn chạy sau khi ngắt mạng.
 *
 *   node scripts/verify-deploy.mjs https://ten-cua-ban.vercel.app
 */

import { chromium, devices } from 'playwright';

const url = process.argv[2];
if (!url) {
  console.error('Thiếu URL. Dùng: node scripts/verify-deploy.mjs https://...');
  process.exit(1);
}

const browser = await chromium.launch();
const context = await browser.newContext({ ...devices['Pixel 7'], locale: 'vi-VN' });
const page = await context.newPage();

let failures = 0;

function check(label, ok, detail = '') {
  console.log(`${ok ? 'OK  ' : 'FAIL'} ${label}${detail ? ` — ${detail}` : ''}`);
  if (!ok) failures += 1;
}

await page.goto(url, { waitUntil: 'load' });

// 1. App dựng được.
//    Phải *chờ* nút hiện ra chứ không hỏi ngay: sự kiện `load` chỉ nói file đã
//    tải xong, còn Vue nạp view theo lối động nên cần thêm một nhịp nữa.
const title = await page.title();
check('trang tải được', title.includes('Sổ Điểm'), `title="${title}"`);

const guestButton = page.getByRole('button', { name: /Dùng ngay/ });
let welcomeVisible = true;
try {
  await guestButton.waitFor({ state: 'visible', timeout: 15_000 });
} catch {
  welcomeVisible = false;
}
check('màn hình chào hiện ra', welcomeVisible);

// 2. Manifest
const manifestHref = await page.locator('link[rel="manifest"]').getAttribute('href');
const manifest = await page.evaluate(async (href) => {
  const response = await fetch(href);
  return response.ok ? response.json() : null;
}, manifestHref);
check('manifest tải được', manifest !== null);
check('manifest khai báo standalone', manifest?.display === 'standalone');
const sizes = (manifest?.icons ?? []).map((icon) => icon.sizes);
check('có icon 192 và 512', sizes.includes('192x192') && sizes.includes('512x512'));
check(
  'có icon maskable',
  (manifest?.icons ?? []).some((icon) => icon.purpose === 'maskable'),
);

// 3. Service worker — điều kiện bắt buộc để cài app và chạy offline
await page.waitForFunction(() => navigator.serviceWorker.controller !== null, null, {
  timeout: 30_000,
});
check('service worker nắm quyền điều khiển trang', true);

const cachedCount = await page.evaluate(async () => {
  const names = await caches.keys();
  let total = 0;
  for (const name of names) {
    total += (await caches.open(name).then((cache) => cache.keys())).length;
  }
  return total;
});
check('app shell đã được cache', cachedCount > 0, `${cachedCount} file`);

// 4. Chạy được khi ngắt mạng
await context.setOffline(true);
await page.reload({ waitUntil: 'load' });
check(
  'mở lại được khi không có mạng',
  await page.getByRole('button', { name: /Dùng ngay/ }).isVisible(),
);

// 5. Ghi được một ván khi offline
await page.getByRole('button', { name: 'Dùng ngay, không cần đăng nhập' }).click();
await page.getByRole('link', { name: /Ván mới/ }).click();
await page.getByPlaceholder('Ví dụ: Tiến lên tối thứ 6').fill('Ván kiểm tra');
await page.getByRole('button', { name: /Tiếp: thêm người chơi/ }).click();
await page.getByLabel('Tên người chơi 1').fill('An');
await page.getByLabel('Tên người chơi 2').fill('Bình');
await page.getByRole('button', { name: 'Bắt đầu ván' }).click();
await page.getByRole('link', { name: /Vòng mới/ }).click();
await page.getByLabel('Điểm của An').fill('-30');
await page.getByLabel('Điểm của Bình').fill('30');
await page.getByRole('button', { name: 'Lưu vòng' }).click();

const board = page.getByRole('main');
await board.getByText('-30').first().waitFor({ timeout: 10_000 });
check('ghi và tính được điểm khi offline', true);

await browser.close();

console.log(failures === 0 ? '\nTất cả đều đạt.' : `\n${failures} hạng mục không đạt.`);
process.exit(failures === 0 ? 0 : 1);
