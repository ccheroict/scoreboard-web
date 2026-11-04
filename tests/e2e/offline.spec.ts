/**
 * Luồng chính, chạy khi **không có mạng**.
 *
 * Đây là test quan trọng nhất của app: toàn bộ lý do dùng PWA thay vì một trang
 * web thường là để dùng được ở chỗ mạng yếu hoặc không có mạng. Test chạy trên
 * bản build thật vì service worker bị tắt ở chế độ dev.
 */

import { test, expect, type Page } from '@playwright/test';

/** Chờ service worker nắm quyền, để lần tải sau lấy được từ cache. */
async function waitForServiceWorker(page: Page) {
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null, null, {
    timeout: 20_000,
  });
}

async function startAsGuest(page: Page) {
  await page.goto('/');
  await page.getByRole('button', { name: 'Dùng ngay, không cần đăng nhập' }).click();
  await expect(page.getByRole('heading', { name: 'Sổ Điểm', level: 1 })).toBeVisible();
}

async function createGame(page: Page, players: string[]) {
  await page.getByRole('link', { name: /Ván mới/ }).click();
  await page.getByPlaceholder('Ví dụ: Tiến lên tối thứ 6').fill('Tiến lên tối thứ 6');
  await page.getByRole('button', { name: /Tiếp: thêm người chơi/ }).click();

  for (const [index, name] of players.entries()) {
    await page.getByLabel(`Tên người chơi ${index + 1}`).fill(name);
  }
  await page.getByRole('button', { name: 'Bắt đầu ván' }).click();
  await expect(page.getByRole('heading', { name: 'Tiến lên tối thứ 6' })).toBeVisible();
}

async function enterRound(page: Page, points: Record<string, number>) {
  await page.getByRole('link', { name: /Vòng mới/ }).click();

  for (const [name, value] of Object.entries(points)) {
    await page.getByLabel(`Điểm của ${name}`).fill(String(value));
  }

  const save = page.getByRole('button', { name: 'Lưu vòng' });
  await expect(save).toBeEnabled();
  await save.click();
  await expect(page.getByRole('heading', { name: 'Chi tiết từng vòng' })).toBeVisible();
}

test('chơi trọn một ván khi đã ngắt mạng', async ({ page, context }) => {
  // Tải lần đầu khi còn mạng để service worker kịp cache app shell — đúng như
  // người dùng thật: cài app ở nhà rồi mang ra chỗ không có wifi.
  await page.goto('/');
  await waitForServiceWorker(page);

  await context.setOffline(true);
  await page.reload();

  await startAsGuest(page);
  await createGame(page, ['An', 'Bình', 'Chi', 'Dũng']);

  await enterRound(page, { An: -30, Bình: 10, Chi: 10, Dũng: 10 });
  await enterRound(page, { An: 20, Bình: -40, Chi: 10, Dũng: 10 });
  await enterRound(page, { An: 15, Bình: 15, Chi: -45, Dũng: 15 });

  // Tổng: An +5, Bình -15, Chi -25, Dũng +35
  const standings = page.getByRole('main').locator('ul > li').first();
  await expect(standings).toContainText('Dũng');
  await expect(standings).toContainText('+35');

  // Sửa vòng 2: đổi -40 thành -60 và cân lại.
  await page.getByRole('row', { name: /^2/ }).click();
  await expect(page.getByRole('heading', { name: /Vòng 2 — sửa/ })).toBeVisible();
  await page.getByLabel('Điểm của Bình').fill('-60');
  await page.getByLabel('Điểm của Dũng').fill('30');
  await page.getByRole('button', { name: 'Lưu vòng' }).click();

  // Bình -35, Dũng +55
  await expect(page.getByRole('main')).toContainText('-35');
  await expect(page.getByRole('main')).toContainText('+55');

  // Dữ liệu sống qua lần tải lại, vẫn đang offline.
  await page.reload();
  await expect(page.getByRole('main')).toContainText('+55');
});

test('zero-sum chặn lưu vòng lệch, và nói rõ còn thiếu bao nhiêu', async ({ page }) => {
  await startAsGuest(page);
  await createGame(page, ['An', 'Bình', 'Chi']);

  await page.getByRole('link', { name: /Vòng mới/ }).click();
  await page.getByLabel('Điểm của An').fill('-30');
  await page.getByLabel('Điểm của Bình').fill('10');

  await expect(page.getByText('Còn thiếu')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Lưu vòng' })).toBeDisabled();

  // Nút dồn phần còn lại làm vòng cân ngay.
  await page.getByRole('button', { name: /Dồn \+20 cho Chi/ }).click();
  await expect(page.getByText('Đã cân')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Lưu vòng' })).toBeEnabled();
});

test('thêm người giữa ván: vòng cũ không đổi, vòng mới có đủ người', async ({ page }) => {
  await startAsGuest(page);
  await createGame(page, ['An', 'Bình']);
  await enterRound(page, { An: -20, Bình: 20 });

  await page.getByRole('link', { name: 'Người chơi' }).click();
  await page.getByLabel('Tên người chơi mới').fill('Chi');
  await page.getByRole('button', { name: /Thêm vào ván/ }).click();
  await expect(page.getByText(/vào từ vòng 2/)).toBeVisible();

  await page.getByRole('link', { name: 'Quay lại' }).click();
  await enterRound(page, { An: -10, Bình: 5, Chi: 5 });

  // Vòng 1 để trống ô của Chi, vòng 2 có đủ ba người.
  const firstRow = page.getByRole('row', { name: /^1/ });
  await expect(firstRow.getByRole('cell').nth(2)).toHaveText('');
  const secondRow = page.getByRole('row', { name: /^2/ });
  await expect(secondRow.getByRole('cell').nth(2)).toHaveText('+5');
});

test('nhập dở rồi thoát: mở lại vẫn còn điểm đã nhập', async ({ page }) => {
  await startAsGuest(page);
  await createGame(page, ['An', 'Bình', 'Chi']);

  await page.getByRole('link', { name: /Vòng mới/ }).click();
  await page.getByLabel('Điểm của An').fill('-30');
  await page.getByLabel('Điểm của Bình').fill('10');

  // Rời màn hình giữa lúc nhập, không bấm lưu.
  await page.getByRole('link', { name: 'Quay lại' }).click();
  await page.getByRole('link', { name: /Vòng mới/ }).click();

  await expect(page.getByText('Đã khôi phục')).toBeVisible();
  await expect(page.getByLabel('Điểm của An')).toHaveValue('-30');
  await expect(page.getByLabel('Điểm của Bình')).toHaveValue('10');
});

test('nút tăng/giảm dùng đúng bước đã chọn khi lập ván', async ({ page }) => {
  await startAsGuest(page);

  // Lập ván với bước 5 thay vì mặc định 1.
  await page.getByRole('link', { name: /Ván mới/ }).click();
  await page.getByPlaceholder('Ví dụ: Tiến lên tối thứ 6').fill('Ván bước 5');
  await page.getByRole('button', { name: 'Bước 5 điểm' }).click();
  await page.getByRole('button', { name: /Tiếp: thêm người chơi/ }).click();
  await page.getByLabel('Tên người chơi 1').fill('An');
  await page.getByLabel('Tên người chơi 2').fill('Bình');
  await page.getByRole('button', { name: 'Bắt đầu ván' }).click();

  // Bảng điểm nhắc lại bước, vì nó khác mặc định.
  await expect(page.getByRole('main')).toContainText('bước 5 điểm');

  await page.getByRole('link', { name: /Vòng mới/ }).click();

  // Ghi điểm chỉ bằng nút, không mở bàn phím: An thua 10, Bình ăn 10.
  await page.getByRole('button', { name: 'Giảm 5 điểm cho An' }).click();
  await page.getByRole('button', { name: 'Giảm 5 điểm cho An' }).click();
  await expect(page.getByLabel('Điểm của An')).toHaveValue('-10');

  await page.getByRole('button', { name: 'Tăng 5 điểm cho Bình' }).click();
  await page.getByRole('button', { name: 'Tăng 5 điểm cho Bình' }).click();
  await expect(page.getByLabel('Điểm của Bình')).toHaveValue('10');

  // Vòng đã cân nên lưu được.
  await expect(page.getByText('Đã cân')).toBeVisible();
  await page.getByRole('button', { name: 'Lưu vòng' }).click();
  await expect(page.getByRole('heading', { name: 'Chi tiết từng vòng' })).toBeVisible();
  await expect(page.getByRole('main')).toContainText('-10');
});

test('chế độ điểm thấp tự xếp hạng tăng dần, bảng chi tiết không đổi cột', async ({ page }) => {
  await startAsGuest(page);

  await page.getByRole('link', { name: /Ván mới/ }).click();
  await page.getByPlaceholder('Ví dụ: Tiến lên tối thứ 6').fill('Golf');
  await page.getByRole('button', { name: 'Điểm thấp xếp trước' }).click();
  await page.getByRole('button', { name: /Tiếp: thêm người chơi/ }).click();
  for (const [index, name] of ['An', 'Bình', 'Chi'].entries()) {
    await page.getByLabel(`Tên người chơi ${index + 1}`).fill(name);
  }
  await page.getByRole('button', { name: 'Bắt đầu ván' }).click();

  await page.getByRole('link', { name: /Vòng mới/ }).click();
  await page.getByLabel('Điểm của An').fill('30');
  await page.getByLabel('Điểm của Bình').fill('-20');
  await page.getByLabel('Điểm của Chi').fill('-10');
  await page.getByRole('button', { name: 'Lưu vòng' }).click();

  // Điểm thấp nhất đứng đầu bảng tổng kết.
  const rankingCards = page.getByRole('main').locator('ul > li');
  await expect(rankingCards.nth(0)).toContainText('Bình');
  await expect(rankingCards.nth(1)).toContainText('Chi');
  await expect(rankingCards.nth(2)).toContainText('An');

  // Cột bảng chi tiết vẫn theo thứ tự thêm người, đúng lựa chọn của người dùng.
  const headers = page.getByRole('columnheader');
  await expect(headers.nth(0)).toHaveText('Vòng');
  await expect(headers.nth(1)).toHaveText('An');
  await expect(headers.nth(2)).toHaveText('Bình');
  await expect(headers.nth(3)).toHaveText('Chi');
});
