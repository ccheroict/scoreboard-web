<script setup lang="ts">
/**
 * Dải thông báo về service worker: có bản mới, hoặc đã sẵn sàng dùng offline.
 *
 * Service worker chạy ở chế độ `prompt`: bản mới được tải sẵn nhưng chỉ có hiệu
 * lực khi người dùng đồng ý. Tự động tải lại trang sẽ xoá mọi thứ đang nhập dở —
 * đúng thứ không được phép xảy ra khi ai đó đang ghi điểm giữa vòng.
 *
 * Dải này nằm **trong luồng nội dung ở đầu màn hình**, không phải một lớp nổi ở
 * đáy. Lý do rút ra từ test đầu-cuối: đáy màn hình là chỗ của nút chính ("Vòng
 * mới", "Lưu vòng", "Bắt đầu ván") vì nó nằm trong tầm ngón tay cái, nên một dải
 * nổi ở đó sẽ chặn đúng nút mà người dùng cần bấm. Nằm trong luồng thì nó đẩy
 * nội dung xuống và không che gì cả.
 */

import { onBeforeUnmount, ref, watch } from 'vue';
import { useRegisterSW } from 'virtual:pwa-register/vue';

const { needRefresh, offlineReady, updateServiceWorker } = useRegisterSW();

const isUpdating = ref(false);

async function update() {
  isUpdating.value = true;
  // `true` = tải lại trang ngay sau khi service worker mới nắm quyền.
  await updateServiceWorker(true);
}

/**
 * Tin "đã sẵn sàng offline" tự biến mất.
 *
 * Nó chỉ là tin vui một lần, không có việc gì cho người dùng làm. Tin "có bản
 * mới" thì ở lại, vì nó cần một quyết định.
 */
const OFFLINE_NOTICE_MS = 6000;
let dismissTimer: ReturnType<typeof setTimeout> | undefined;

watch(offlineReady, (ready) => {
  clearTimeout(dismissTimer);
  if (ready) {
    dismissTimer = setTimeout(() => {
      offlineReady.value = false;
    }, OFFLINE_NOTICE_MS);
  }
});

onBeforeUnmount(() => clearTimeout(dismissTimer));
</script>

<template>
  <div
    v-if="needRefresh"
    class="flex items-center gap-3 border-b border-brand-500/40 bg-brand-600/15 px-4 py-3"
    role="status"
  >
    <span class="min-w-0 flex-1 text-sm text-ink-200">Đã có bản mới của app.</span>
    <button
      type="button"
      class="btn btn-primary shrink-0 px-3 text-sm"
      :disabled="isUpdating"
      @click="update"
    >
      {{ isUpdating ? 'Đang cập nhật…' : 'Cập nhật' }}
    </button>
  </div>

  <div
    v-else-if="offlineReady"
    class="border-b border-ink-800 bg-ink-900 px-4 py-2 text-center text-sm text-ink-400"
    role="status"
  >
    App đã sẵn sàng dùng khi không có mạng.
  </div>
</template>
