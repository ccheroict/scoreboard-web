/**
 * Smoke test cho khung app: dựng được App cùng **router thật** (kể cả luật đưa
 * người mở lần đầu qua màn hình chào) và Pinia. Mục đích là phát hiện sớm lỗi
 * cấu hình chứ không kiểm tra nội dung giao diện.
 */
import { describe, it, expect, beforeEach } from 'vitest';
import { mount, flushPromises } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import App from '../../src/App.vue';
import { router } from '../../src/router';
import { useAuthStore } from '../../src/stores/authStore';

beforeEach(() => {
  // Phải có Pinia hoạt động *trước* khi điều hướng: luật chuyển hướng của router
  // đọc trạng thái từ store.
  setActivePinia(createPinia());
});

describe('khung app', () => {
  it('lần mở đầu tiên: dựng được và hiện màn hình chào', async () => {
    await router.push('/');
    await router.isReady();

    const wrapper = mount(App, { global: { plugins: [router] } });
    await flushPromises();

    expect(router.currentRoute.value.name).toBe('welcome');
    expect(wrapper.text()).toContain('Dùng ngay, không cần đăng nhập');
  });

  it('đã chọn chế độ: dựng được và hiện trang chủ', async () => {
    useAuthStore().continueAsGuest();

    await router.push('/');
    await router.isReady();

    const wrapper = mount(App, { global: { plugins: [router] } });
    await flushPromises();

    expect(router.currentRoute.value.name).toBe('home');
    expect(wrapper.text()).toContain('Sổ Điểm');
  });
});
