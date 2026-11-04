<script setup lang="ts">
/**
 * Nút cho hành động cần xác nhận.
 *
 * Dùng khối xác nhận hiện ngay tại chỗ, không dùng `window.confirm`: hộp thoại
 * của trình duyệt trên điện thoại hiện kèm tên miền, không dịch được sang tiếng
 * Việt, và trong app đã cài về màn hình chính thì nó trông như lỗi hệ thống.
 *
 * Câu hỏi luôn nói hậu quả, không chỉ hỏi "chắc chưa" — người đọc cần biết họ
 * mất gì khi bấm tiếp.
 */

import { ref } from 'vue';

defineProps<{
  /** Chữ trên nút lúc chưa hỏi, ví dụ "Xoá vòng". */
  label: string;
  /** Câu hỏi kèm hậu quả. */
  question: string;
  /** Chữ trên nút khẳng định, ví dụ "Xoá". */
  confirmLabel: string;
  disabled?: boolean;
}>();

const emit = defineEmits<{ confirm: [] }>();

const asking = ref(false);

function confirm() {
  asking.value = false;
  emit('confirm');
}
</script>

<template>
  <div>
    <button
      v-if="!asking"
      type="button"
      class="btn btn-danger w-full"
      :disabled="disabled"
      @click="asking = true"
    >
      {{ label }}
    </button>

    <div v-else class="card flex flex-col gap-3 border-loss-500/40">
      <p class="text-sm text-ink-200">{{ question }}</p>
      <div class="flex gap-2">
        <button type="button" class="btn btn-ghost flex-1" @click="asking = false">Huỷ</button>
        <button type="button" class="btn btn-danger flex-1" @click="confirm">
          {{ confirmLabel }}
        </button>
      </div>
    </div>
  </div>
</template>
