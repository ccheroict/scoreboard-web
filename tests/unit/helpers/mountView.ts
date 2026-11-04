/**
 * Dựng một view kèm router và Pinia sạch.
 *
 * Dùng router thật (chỉ đổi history sang bộ nhớ) và bộ tuyến thật, để test bắt
 * được cả lỗi tên tuyến sai — thứ mà RouterLink giả lập sẽ bỏ qua và chỉ lộ ra
 * khi người dùng bấm vào.
 */

import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { createPinia, setActivePinia, type Pinia } from 'pinia';
import { createMemoryHistory, createRouter, type Router } from 'vue-router';
import type { Component } from 'vue';
import { routes } from '../../../src/router';

export interface MountedView {
  wrapper: VueWrapper;
  router: Router;
  pinia: Pinia;
}

export async function mountView(
  component: Component,
  options: {
    route?: string;
    /**
     * Dùng lại Pinia của một view đã dựng trước đó.
     *
     * Cần cho những test đi qua hai màn hình, ví dụ xoá vòng ở màn hình sửa rồi
     * kiểm dải hoàn tác trên bảng điểm: trạng thái hoàn tác nằm trong store, nên
     * hai màn hình phải chia sẻ cùng một store như khi chạy thật.
     */
    pinia?: Pinia;
  } = {},
): Promise<MountedView> {
  const pinia = options.pinia ?? createPinia();
  setActivePinia(pinia);

  const router = createRouter({ history: createMemoryHistory(), routes });
  await router.push(options.route ?? '/');
  await router.isReady();

  const wrapper = mount(component, {
    global: { plugins: [pinia, router] },
    attachTo: document.body,
  });
  await flushPromises();

  return { wrapper, router, pinia };
}

/** Gõ vào ô nhập tìm theo nhãn trợ năng. */
export async function fillByLabel(
  wrapper: VueWrapper,
  ariaLabelOrId: string,
  value: string,
): Promise<void> {
  const field = wrapper.find<HTMLInputElement>(
    `[aria-label="${ariaLabelOrId}"], #${CSS.escape(ariaLabelOrId)}`,
  );
  if (!field.exists()) throw new Error(`Không tìm thấy ô nhập "${ariaLabelOrId}"`);
  await field.setValue(value);
}

/**
 * Phần giao diện để tìm trong đó — cả cây của một component hoặc một vùng nhỏ
 * như một thẻ `<li>`. Khoanh vùng là cần thiết khi cùng một chữ xuất hiện nhiều
 * lần trên trang, ví dụ mỗi người chơi có một nút "Cho rời ván".
 */
interface Searchable {
  findAll(selector: string): { text(): string; trigger(event: string): Promise<void> }[];
}

/** Bấm nút theo nội dung chữ trên nút. */
export async function clickByText(wrapper: Searchable, text: string): Promise<void> {
  const target = wrapper
    .findAll('button, a')
    .find((el) => el.text().replace(/\s+/gu, ' ').includes(text));
  if (!target) throw new Error(`Không tìm thấy nút có chữ "${text}"`);
  await target.trigger('click');
  await flushPromises();
}

/**
 * Chờ tới khi một điều kiện thành đúng.
 *
 * Cần thiết vì một thao tác của người dùng có thể kéo theo cả ghi IndexedDB lẫn
 * điều hướng tới view nạp động — nhiều nhịp hơn `flushPromises()` một lần bao
 * quát được, và số nhịp cụ thể là chi tiết nội bộ không nên viết cứng vào test.
 */
export async function waitFor(
  predicate: () => boolean | Promise<boolean>,
  options: { timeout?: number; label?: string } = {},
): Promise<void> {
  // Ngưỡng chờ rộng tay có chủ ý. Thao tác chậm nhất được chờ ở đây là lần ghi
  // nháp vòng điểm, vốn đã hoãn 400ms; khi Vitest chạy nhiều worker song song
  // thì timer của trình duyệt giả lập bị trễ thêm đáng kể. Ngưỡng 2 giây từng
  // làm test chập chờn — fail khi chạy cùng file khác, pass khi chạy riêng. Test
  // sai thật vẫn fail, chỉ là mất thêm vài giây mới báo; đó là cái giá rẻ hơn
  // nhiều so với một bộ test không tin được.
  const deadline = Date.now() + (options.timeout ?? 8000);

  while (Date.now() < deadline) {
    await flushPromises();
    // `await` cả kết quả đồng bộ lẫn Promise. Không có bước này thì một predicate
    // `async` sẽ luôn trả về Promise — một giá trị truthy — và hàm thoát ngay ở
    // lần lặp đầu, khiến test "chờ" mà thực ra không chờ gì cả.
    if (await predicate()) return;
    await new Promise((resolve) => setTimeout(resolve, 5));
  }

  throw new Error(`Hết thời gian chờ${options.label ? `: ${options.label}` : ''}`);
}
