<script setup lang="ts">
/**
 * Thanh tiêu đề dính trên đỉnh màn hình.
 *
 * Dính (`sticky`) thay vì cố định (`fixed`) để không phải bù chiều cao bằng
 * padding ở từng view — thứ rất dễ lệch khi chiều cao header đổi.
 */

defineProps<{
  title: string;
  /** Tuyến để nút quay lại trỏ về. Bỏ trống thì không hiện nút. */
  backTo?: string;
}>();
</script>

<template>
  <header
    class="pt-safe sticky top-0 z-20 border-b border-ink-700 bg-white/95 backdrop-blur"
  >
    <div class="flex min-h-touch items-center gap-1 px-2 py-2">
      <RouterLink
        v-if="backTo"
        :to="backTo"
        class="btn btn-ghost min-w-touch px-2"
        aria-label="Quay lại"
      >
        <svg class="size-5" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path
            d="M15 18l-6-6 6-6"
            stroke="currentColor"
            stroke-width="2.5"
            stroke-linecap="round"
            stroke-linejoin="round"
          />
        </svg>
      </RouterLink>

      <h1 class="flex-1 truncate px-1 text-lg font-bold text-ink-200">{{ title }}</h1>

      <!-- Hành động riêng của từng màn hình, ví dụ nút "Kết thúc ván". -->
      <slot name="actions" />
    </div>
    <slot name="below" />
  </header>
</template>
