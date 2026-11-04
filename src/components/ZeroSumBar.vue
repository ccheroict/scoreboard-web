<script setup lang="ts">
/**
 * Thanh tổng kết dính đáy màn hình nhập điểm.
 *
 * Luôn hiện tổng của vòng đang nhập, và khi ván bật zero-sum thì hiện cả số
 * **còn thiếu**. Hiện số còn thiếu quan trọng hơn hiện tổng: trọng tài không
 * cần biết đang lệch bao nhiêu, họ cần biết phải ghi thêm bao nhiêu cho người
 * cuối — và đó đúng là con số này.
 */

import { computed } from 'vue';
import { formatPoints } from '../domain/money';

const props = defineProps<{
  sum: number;
  remaining: number;
  zeroSum: boolean;
  /** Lý do chưa lưu được, nếu có. Để trống nghĩa là lưu được. */
  blockedReason: string | null;
}>();

const balanced = computed(() => props.remaining === 0);
</script>

<template>
  <div class="pb-safe sticky bottom-0 border-t border-ink-800 bg-ink-900/97 px-4 pt-3 backdrop-blur">
    <div class="flex items-baseline justify-between gap-3">
      <span class="text-sm text-ink-400">
        Tổng vòng:
        <span class="ml-1 font-mono font-bold tabular-nums text-ink-200">{{ formatPoints(sum) }}</span>
      </span>

      <!-- `aria-live` vì đây là nơi duy nhất nói vòng còn lệch bao nhiêu: người
           dùng trình đọc màn hình cần nghe con số này đổi khi họ nhập, chứ không
           chỉ nghe nút lưu bị vô hiệu. -->
      <span
        v-if="zeroSum"
        class="text-sm font-semibold"
        :class="balanced ? 'text-gain-400' : 'text-warn-400'"
        aria-live="polite"
      >
        <template v-if="balanced">✓ Đã cân</template>
        <template v-else>
          Còn thiếu
          <span class="ml-1 font-mono tabular-nums">{{ formatPoints(remaining) }}</span>
        </template>
      </span>
    </div>

    <!-- Nút phụ do màn hình cha đặt vào, ví dụ "Dồn phần còn lại cho Dũng". -->
    <slot name="helper" />

    <!-- Lý do bị chặn nằm ngay trên nút, để không ai phải đoán vì sao nút mờ.
         `aria-live` để trình đọc màn hình thông báo khi lý do đổi. -->
    <p v-if="blockedReason" class="mt-2 text-sm text-loss-400" aria-live="polite">
      {{ blockedReason }}
    </p>

    <div class="py-3">
      <slot name="action" />
    </div>
  </div>
</template>
