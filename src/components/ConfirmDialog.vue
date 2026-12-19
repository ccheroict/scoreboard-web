<script setup lang="ts">
/**
 * Hộp thoại xác nhận nổi giữa màn hình.
 *
 * Dùng khi một thao tác cần dừng người dùng lại và che phần còn lại của màn hình,
 * khác `ConfirmAction` hiện khối hỏi ngay tại chỗ. Tự dựng bằng một lớp phủ thay
 * vì `<dialog>`/`window.confirm`: hộp thoại gốc của trình duyệt điện thoại hiện kèm
 * tên miền và không đổi được chữ trên nút.
 *
 * Đóng (không xác nhận) bằng nút Huỷ, bấm ra vùng tối bên ngoài, hoặc phím Esc.
 */
import { onBeforeUnmount, onMounted, useId } from 'vue';
const props = defineProps<{
  title: string;
  message: string;
  confirmLabel: string;
  /** Nút xác nhận màu đỏ cho thao tác khó hoàn lại. */
  danger?: boolean;
}>();
const emit = defineEmits<{ confirm: []; cancel: [] }>();
const id = useId();
function onKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape') emit('cancel');
}
onMounted(() => window.addEventListener('keydown', onKeydown));
onBeforeUnmount(() => window.removeEventListener('keydown', onKeydown));
</script>

<template>
  <div
    class="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
    @click.self="emit('cancel')"
  >
    <div
      class="card flex w-full max-w-sm flex-col gap-4"
      :class="props.danger ? 'border-loss-500/40' : 'border-warn-400/40'"
      role="alertdialog"
      aria-modal="true"
      :aria-labelledby="`${id}-title`"
      :aria-describedby="`${id}-text`"
    >
      <h2 :id="`${id}-title`" class="text-lg font-bold text-ink-200">{{ props.title }}</h2>
      <p :id="`${id}-text`" class="text-sm text-ink-200">{{ props.message }}</p>
      <div class="flex gap-2">
        <button type="button" class="btn btn-ghost flex-1" @click="emit('cancel')">Huỷ</button>
        <button
          type="button"
          class="btn flex-1"
          :class="props.danger ? 'btn-danger' : 'btn-primary'"
          @click="emit('confirm')"
        >
          {{ props.confirmLabel }}
        </button>
      </div>
    </div>
  </div>
</template>
