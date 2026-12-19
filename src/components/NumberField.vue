<script setup lang="ts">
/**
 * Ô nhập số nguyên, có thể âm.
 *
 * Dùng `type="text"` kèm `inputmode="numeric"` chứ không dùng `type="number"`:
 * `type="number"` cho phép gõ `1e5`, `1.5`, và trên một số bàn phím Android nó
 * tự chèn dấu thập phân theo ngôn ngữ máy — toàn bộ đều là thứ app này không
 * nhận. Ở đây ký tự được lọc ngay khi gõ nên ô không bao giờ chứa giá trị vô
 * nghĩa.
 *
 * Bàn phím số trên cả iOS và Android **không có dấu trừ**, nên nút `±` không
 * phải là tiện nghi mà là cách duy nhất để nhập điểm âm bằng một tay.
 */

import { ref, watch } from 'vue';

const props = withDefaults(
  defineProps<{
    modelValue: number | null;
    placeholder?: string;
    ariaLabel?: string;
    /** Cho nhập số âm. Tắt ở những chỗ số âm không có nghĩa, ví dụ bước tăng/giảm. */
    allowNegative?: boolean;
    /** Hiện nút đổi dấu `±`. */
    signToggle?: boolean;
    /** Hiện nút xoá nhanh nội dung ô. */
    clearable?: boolean;
    /** Tô viền đỏ khi ô này đang có lỗi. */
    invalid?: boolean;
    /** Khoá ô: không gõ, không đổi dấu, không xoá được. Dùng cho giá trị tự tính. */
    disabled?: boolean;
  }>(),
  { allowNegative: true, signToggle: false, clearable: false, invalid: false, disabled: false },
);

const emit = defineEmits<{ 'update:modelValue': [number | null] }>();

const inputEl = ref<HTMLInputElement | null>(null);
const text = ref(props.modelValue === null ? '' : String(props.modelValue));

/** Chuỗi đang gõ thành số. `''` và `'-'` là các trạng thái "chưa có số". */
function parse(raw: string): number | null {
  if (raw === '' || raw === '-') return null;
  const value = Number(raw);
  return Number.isInteger(value) ? value : null;
}

/** Bỏ mọi ký tự không phải chữ số, giữ tối đa một dấu trừ ở đầu. */
function clean(raw: string): string {
  const negative = props.allowNegative && raw.trimStart().startsWith('-');
  const digits = raw.replace(/\D/gu, '');
  return negative ? `-${digits}` : digits;
}

watch(
  () => props.modelValue,
  (value) => {
    // Chỉ ghi đè nội dung ô khi giá trị bên ngoài thực sự khác thứ đang gõ.
    // Ghi đè vô điều kiện sẽ xoá dấu trừ vừa bấm (lúc đó giá trị vẫn là null)
    // và làm con trỏ nhảy về cuối giữa lúc người dùng đang sửa số.
    if (parse(text.value) !== value) {
      text.value = value === null ? '' : String(value);
    }
  },
);

function onInput(event: Event) {
  const el = event.target as HTMLInputElement;
  const cleaned = clean(el.value);
  // Đồng bộ lại DOM khi có ký tự bị lọc: Vue không vẽ lại nếu `text` không đổi,
  // và ô sẽ còn hiện ký tự vừa bị loại.
  if (el.value !== cleaned) el.value = cleaned;
  text.value = cleaned;
  emit('update:modelValue', parse(cleaned));
}

/**
 * Đổi dấu. Khi ô đang trống thì đặt sẵn dấu trừ, để chuỗi thao tác tự nhiên là
 * "bấm ±, gõ 30" ra `-30` — trong các trò chơi bài phần lớn điểm nhập là điểm âm.
 */
function toggleSign() {
  const current = parse(text.value);

  if (current === null) {
    text.value = text.value.startsWith('-') ? '' : '-';
    emit('update:modelValue', null);
  } else {
    const flipped = -current;
    text.value = String(flipped);
    emit('update:modelValue', flipped);
  }

  inputEl.value?.focus();
}

function clear() {
  text.value = '';
  emit('update:modelValue', null);
  inputEl.value?.focus();
}

defineExpose({ focus: () => inputEl.value?.focus() });
</script>

<template>
  <div class="flex items-stretch gap-1.5">
    <button
      v-if="signToggle"
      type="button"
      class="btn btn-ghost min-w-touch shrink-0 px-0 text-xl leading-none"
      :disabled="disabled"
      aria-label="Đổi dấu điểm"
      @click="toggleSign"
    >
      ±
    </button>

    <input
      ref="inputEl"
      :value="text"
      type="text"
      inputmode="numeric"
      autocomplete="off"
      enterkeyhint="next"
      class="field min-w-0 flex-1 text-right font-mono tabular-nums disabled:opacity-70"
      :class="invalid ? 'border-loss-500' : ''"
      :placeholder="placeholder"
      :aria-label="ariaLabel"
      :aria-invalid="invalid || undefined"
      :disabled="disabled"
      @input="onInput"
    />

    <button
      v-if="clearable"
      type="button"
      class="btn btn-ghost min-w-touch shrink-0 px-0"
      aria-label="Xoá điểm đã nhập"
      :disabled="disabled || text === ''"
      @click="clear"
    >
      <!-- Thùng rác: nút này xoá điểm của người chơi trong vòng, dấu × dễ bị
           hiểu nhầm là "đóng". -->
      <svg class="size-5" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path
          d="M4 7h16M10 11v6M14 11v6M5 7l1 12a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2l1-12M9 7V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v3"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round"
        />
      </svg>
    </button>
  </div>
</template>
