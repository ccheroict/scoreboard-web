<script setup lang="ts">
/**
 * Nút "Đăng nhập với Google".
 *
 * Nút thật do thư viện của Google vẽ vào phần tử trống bên dưới. Trước khi vẽ
 * xong (hoặc khi không vẽ được vì mất mạng), component hiện trạng thái thay thế.
 * Khi chưa cấu hình Client ID, component không hiện gì; màn hình cha cũng ẩn
 * đường phân cách "hoặc" để chế độ khách trông như lựa chọn chính, không phải
 * phương án dự phòng cho một tính năng chưa bật.
 */

import { onMounted, ref } from 'vue';
import { isGoogleSignInConfigured, mountGoogleButton } from '../infra/googleAuth';
import type { GoogleIdentity } from '../infra/googleAuth';

const emit = defineEmits<{ identity: [GoogleIdentity] }>();

const container = ref<HTMLElement | null>(null);
// Khi chưa cấu hình, component rỗng ngay từ lần vẽ đầu tiên — không nháy dòng
// "đang tải" trước khi `onMounted` kịp phát hiện thiếu Client ID.
const status = ref<'loading' | 'ready' | 'unavailable' | 'unconfigured'>(
  isGoogleSignInConfigured() ? 'loading' : 'unconfigured',
);
const message = ref<string | null>(null);

async function setUp() {
  if (!isGoogleSignInConfigured()) {
    status.value = 'unconfigured';
    return;
  }

  // Không có mạng thì khỏi phải chờ hết thời gian hẹn giờ mới biết là không được.
  if (navigator.onLine === false) {
    status.value = 'unavailable';
    message.value = 'Cần có mạng để đăng nhập. Bạn vẫn dùng app được mà không cần đăng nhập.';
    return;
  }

  status.value = 'loading';
  message.value = null;

  try {
    await mountGoogleButton(
      container.value!,
      (identity) => emit('identity', identity),
      (error) => {
        message.value = error;
      },
    );
    status.value = 'ready';
  } catch (error) {
    status.value = 'unavailable';
    message.value = error instanceof Error ? error.message : 'Không dùng được Google Sign-In.';
  }
}

onMounted(setUp);
</script>

<template>
  <div class="flex flex-col items-stretch gap-2">
    <!-- Phần tử Google vẽ nút vào. Luôn có trong cây DOM vì thư viện cần nó ngay
         lúc gọi, không chờ được thêm sau. -->
    <div ref="container" class="flex justify-center" :class="status === 'ready' ? '' : 'hidden'" />

    <p v-if="status === 'loading'" class="text-center text-sm text-ink-400">
      Đang tải Google Sign-In…
    </p>

    <template v-if="status === 'unavailable'">
      <p class="text-center text-sm text-warn-400">{{ message }}</p>
      <button type="button" class="btn btn-ghost text-sm" @click="setUp">Thử lại</button>
    </template>

    <p v-else-if="message" class="text-center text-sm text-loss-400">{{ message }}</p>
  </div>
</template>
