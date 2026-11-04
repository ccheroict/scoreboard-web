/**
 * Chụp ảnh các màn hình trên kích thước điện thoại.
 *
 * Công cụ để tự xem lại giao diện trong lúc phát triển, không phải test — nó
 * không khẳng định điều gì, chỉ ghi ảnh ra `artifacts/`.
 *
 *   npx vite preview --port 4173     # ở một cửa sổ khác
 *   node scripts/screenshots.mjs
 */

import { mkdir } from 'node:fs/promises';
import { chromium, devices } from 'playwright';

const BASE = process.env.BASE_URL ?? 'http://localhost:4173';
const OUT = 'artifacts';

const browser = await chromium.launch();
const context = await browser.newContext({ ...devices['Pixel 7'], locale: 'vi-VN' });
const page = await context.newPage();

await mkdir(OUT, { recursive: true });

async function shot(name) {
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${OUT}/${name}.png` });
  console.log(`-> ${OUT}/${name}.png`);
}

// 1. Màn hình chào
await page.goto(`${BASE}/#/`);
await page.waitForSelector('text=Dùng ngay');
await shot('01-welcome');

await page.getByRole('button', { name: 'Dùng ngay, không cần đăng nhập' }).click();
await page.waitForSelector('text=Chưa có ván nào');
await shot('02-home-empty');

// 2. Lập ván
await page.getByRole('link', { name: /Ván mới/ }).click();
await page.getByPlaceholder('Ví dụ: Tiến lên tối thứ 6').fill('Tiến lên tối thứ 6');
await page.getByRole('button', { name: 'Bước 5 điểm' }).click();
await page.getByRole('switch', { name: /Quy đổi điểm thành tiền/ }).click();
await page.getByRole('button', { name: '2.000 ₫' }).click();
await shot('03-new-game-rules');

await page.getByRole('button', { name: /Tiếp: thêm người chơi/ }).click();
const names = ['An', 'Bình', 'Chi', 'Dũng'];
for (const [index, name] of names.entries()) {
  await page.getByLabel(`Tên người chơi ${index + 1}`).fill(name);
}
await page.getByLabel('Điểm khởi đầu của người chơi 1').fill('100');
await shot('04-new-game-players');

await page.getByRole('button', { name: 'Bắt đầu ván' }).click();
await page.waitForSelector('text=Chi tiết từng vòng');

// 3. Nhập điểm — trạng thái chưa cân
await page.getByRole('link', { name: /Vòng mới/ }).click();
await page.getByLabel('Điểm của An').fill('-30');
await page.getByLabel('Điểm của Bình').fill('10');
await shot('05-round-entry-unbalanced');

await page.getByLabel('Điểm của Chi').fill('10');
await page.getByLabel('Điểm của Dũng').fill('10');
await shot('06-round-entry-balanced');
await page.getByRole('button', { name: 'Lưu vòng' }).click();
await page.waitForSelector('text=Chi tiết từng vòng');

// Thêm vài vòng nữa cho bảng điểm có nội dung
const rounds = [
  { An: 20, Bình: -40, Chi: 10, Dũng: 10 },
  { An: 15, Bình: 15, Chi: -45, Dũng: 15 },
  { An: -25, Bình: 5, Chi: 5, Dũng: 15 },
];
for (const round of rounds) {
  await page.getByRole('link', { name: /Vòng mới/ }).click();
  for (const [name, value] of Object.entries(round)) {
    await page.getByLabel(`Điểm của ${name}`).fill(String(value));
  }
  await page.getByRole('button', { name: 'Lưu vòng' }).click();
  await page.waitForSelector('text=Chi tiết từng vòng');
}

await shot('07-board');
await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
await shot('08-board-table');

// 4. Người chơi
await page.getByRole('link', { name: 'Người chơi' }).click();
await page.waitForSelector('text=Thêm người chơi');
await shot('09-players');

// 5. Trang chủ có ván
await page.goto(`${BASE}/#/`);
await page.waitForSelector('text=Đang chơi');
await shot('10-home-with-game');

// 6. Tài khoản & dữ liệu
await page.getByRole('link', { name: /Tài khoản/ }).click();
await page.waitForSelector('text=Xuất dữ liệu');
await shot('11-account');

await browser.close();
