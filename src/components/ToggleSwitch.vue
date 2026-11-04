<script setup lang="ts">
/**
 * Công tắc bật/tắt.
 *
 * Dùng `<button role="switch">` thay vì checkbox tạo dáng bằng CSS, để trình
 * đọc màn hình đọc đúng là công tắc và trạng thái hiện tại. Cả khối (nhãn + mô
 * tả + công tắc) đều bấm được, vì trên điện thoại nhắm vào con trượt nhỏ bằng
 * ngón tay là việc khó chịu.
 */

const props = defineProps<{
  modelValue: boolean;
  label: string;
  /** Câu giải thích ngắn đặt dưới nhãn. */
  hint?: string;
}>();

const emit = defineEmits<{ 'update:modelValue': [boolean] }>();
</script>

<template>
  <button
    type="button"
    role="switch"
    :aria-checked="props.modelValue"
    class="flex w-full items-center gap-3 rounded-xl py-1 text-left"
    @click="emit('update:modelValue', !props.modelValue)"
  >
    <span class="min-w-0 flex-1">
      <span class="block font-semibold text-ink-200">{{ label }}</span>
      <span v-if="hint" class="mt-0.5 block text-sm leading-snug text-ink-400">{{ hint }}</span>
    </span>

    <span
      class="relative h-7 w-12 shrink-0 rounded-full transition-colors"
      :class="props.modelValue ? 'bg-brand-600' : 'bg-ink-700'"
      aria-hidden="true"
    >
      <span
        class="absolute top-1 size-5 rounded-full bg-white transition-all"
        :class="props.modelValue ? 'left-6' : 'left-1'"
      />
    </span>
  </button>
</template>
