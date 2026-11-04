/**
 * Điều kiện để cài app về màn hình chính.
 *
 * Trình duyệt chỉ cho "Thêm vào màn hình chính" khi đủ một bộ điều kiện cụ thể.
 * Test này kiểm từng điều kiện đó, vì nếu thiếu một cái thì nút cài đặt lặng lẽ
 * không xuất hiện — không có lỗi nào để lần ra.
 */

import { test, expect } from '@playwright/test';

test('manifest khai báo đủ thứ cần để cài được app', async ({ page, request }) => {
  await page.goto('/');

  const href = await page.locator('link[rel="manifest"]').getAttribute('href');
  expect(href).toBeTruthy();

  const response = await request.get(new URL(href!, page.url()).toString());
  expect(response.ok()).toBe(true);

  const manifest = await response.json();

  expect(manifest.name).toBeTruthy();
  expect(manifest.short_name).toBeTruthy();
  expect(manifest.start_url).toBeTruthy();
  expect(manifest.display).toBe('standalone');
  expect(manifest.lang).toBe('vi');

  // Android cần icon 192 và 512; bản maskable để icon không bị cắt góc.
  const sizes = manifest.icons.map((icon: { sizes: string }) => icon.sizes);
  expect(sizes).toContain('192x192');
  expect(sizes).toContain('512x512');
  expect(
    manifest.icons.some((icon: { purpose?: string }) => icon.purpose === 'maskable'),
  ).toBe(true);
});

test('service worker đăng ký được và cache app shell', async ({ page }) => {
  await page.goto('/');

  await page.waitForFunction(() => navigator.serviceWorker.controller !== null, null, {
    timeout: 20_000,
  });

  const cachedCount = await page.evaluate(async () => {
    const names = await caches.keys();
    let total = 0;
    for (const name of names) {
      const cache = await caches.open(name);
      total += (await cache.keys()).length;
    }
    return total;
  });

  expect(cachedCount).toBeGreaterThan(0);
});

test('mọi icon khai báo trong manifest đều tải được', async ({ page, request }) => {
  await page.goto('/');
  const href = await page.locator('link[rel="manifest"]').getAttribute('href');
  const manifest = await (await request.get(new URL(href!, page.url()).toString())).json();

  for (const icon of manifest.icons as { src: string }[]) {
    const iconResponse = await request.get(new URL(icon.src, new URL(href!, page.url())).toString());
    expect(iconResponse.ok(), `icon ${icon.src} phải tải được`).toBe(true);
  }
});

test('ô nhập có cỡ chữ tối thiểu 16px để iOS không tự phóng màn hình', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Dùng ngay, không cần đăng nhập' }).click();
  await page.getByRole('link', { name: /Ván mới/ }).click();

  const fontSize = await page
    .getByPlaceholder('Ví dụ: Tiến lên tối thứ 6')
    .evaluate((el) => Number.parseFloat(getComputedStyle(el).fontSize));

  expect(fontSize).toBeGreaterThanOrEqual(16);
});

test('vùng chạm của các nút chính đạt tối thiểu 44px', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Dùng ngay, không cần đăng nhập' }).click();
  await page.getByRole('link', { name: /Ván mới/ }).click();
  await page.getByPlaceholder('Ví dụ: Tiến lên tối thứ 6').fill('Ván kiểm tra');
  await page.getByRole('button', { name: /Tiếp: thêm người chơi/ }).click();

  // Nút đổi dấu là nút nhỏ nhất trên màn hình nhập điểm.
  const signToggle = page.getByRole('button', { name: 'Đổi dấu điểm' }).first();
  const box = await signToggle.boundingBox();

  expect(box!.height).toBeGreaterThanOrEqual(44);
  expect(box!.width).toBeGreaterThanOrEqual(44);
});
