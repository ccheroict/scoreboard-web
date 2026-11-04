/**
 * Bản thay thế của `virtual:pwa-register/vue` khi chạy test.
 *
 * Module đó là module ảo do `vite-plugin-pwa` sinh ra lúc dev/build và không tồn
 * tại trong môi trường test. Ở đây nó trả về trạng thái "không có bản mới, chưa
 * sẵn sàng offline" — tức là đường đi bình thường, để test của các màn hình khác
 * không bị dải thông báo cập nhật chen vào.
 *
 * Hành vi thật của dải thông báo được kiểm bằng test đầu-cuối trên bản build
 * thật, nơi service worker có thật (xem `tests/e2e/pwa.spec.ts`).
 */

import { ref } from 'vue';

export function useRegisterSW() {
  return {
    needRefresh: ref(false),
    offlineReady: ref(false),
    updateServiceWorker: async () => {},
  };
}
