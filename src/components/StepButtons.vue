<script setup lang="ts">
/**
 * Cặp nút giảm/tăng điểm theo bước của ván.
 *
 * Hai lựa chọn thiết kế đáng nói:
 *
 * **Nút nằm thành một hàng riêng, không chen cạnh ô nhập.** Một dòng người chơi
 * mà có `−`, ô nhập, `+`, `±`, `×` là năm vùng chạm; trên màn hình 360px thì mỗi
 * vùng còn chưa tới 44px, tức là bấm trượt. Hàng riêng cho phép mỗi nút rộng
 * một phần tư thẻ (khoảng 80px trên màn 360px), vẫn dư so với 44px.
 *
 * **Màu mang nghĩa trực tiếp.** Nút cộng luôn xanh, nút trừ luôn đỏ, nên nhìn
 * thoáng qua vẫn bấm đúng mà không cần đọc dấu. Con số bước vẫn hiện trên nút
 * (`−5`, `+5`) để màu không phải dấu hiệu duy nhất và người dùng không phải nhớ
 * bước đã chọn khi lập ván.
 */

import { formatNumber } from '../domain/money';

const props = defineProps<{
  /** Bước tăng/giảm, luôn là số dương. */
  step: number;
  /** Tên người chơi, để nhãn trợ năng nói rõ nút này của ai. */
  playerName: string;
  /** Khoá cả hai nút, ví dụ với người cầm cờ có điểm tự tính. */
  disabled?: boolean;
}>();

const emit = defineEmits<{ step: [delta: number] }>();
</script>

<template>
  <!-- Rộng bằng nửa thẻ và dạt phải, thẳng hàng với ô điểm. Chỉ thu chiều
       ngang: chiều cao giữ 44px (min-h-touch), thấp hơn thì bấm trượt. -->
  <div class="ml-auto grid w-1/2 grid-cols-2 gap-2">
    <button
      type="button"
      class="btn btn-minus min-h-touch gap-1.5"
      :disabled="props.disabled"
      :aria-label="`Giảm ${props.step} điểm cho ${props.playerName}`"
      @click="emit('step', -props.step)"
    >
      <svg class="size-4 shrink-0" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path d="M5 12h14" stroke="currentColor" stroke-width="3" stroke-linecap="round" />
      </svg>
      <span class="font-mono tabular-nums">{{ formatNumber(props.step) }}</span>
    </button>

    <button
      type="button"
      class="btn btn-plus min-h-touch gap-1.5"
      :disabled="props.disabled"
      :aria-label="`Tăng ${props.step} điểm cho ${props.playerName}`"
      @click="emit('step', props.step)"
    >
      <svg class="size-4 shrink-0" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path
          d="M12 5v14M5 12h14"
          stroke="currentColor"
          stroke-width="3"
          stroke-linecap="round"
        />
      </svg>
      <span class="font-mono tabular-nums">{{ formatNumber(props.step) }}</span>
    </button>
  </div>
</template>
