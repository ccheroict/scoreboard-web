<script setup lang="ts">
/**
 * Một ván trong danh sách trang chủ.
 *
 * Hiện người đang dẫn đầu ngay trên thẻ: khi có vài ván cùng tên kiểu "Tiến lên
 * tối thứ 6", tên người dẫn đầu là thứ giúp nhận ra ván nào nhanh hơn cả ngày
 * tháng.
 */

import { computed } from 'vue';
import type { Game } from '../domain/types';
import { computeStandings, sortByRank } from '../domain/scoring';
import { formatPoints } from '../domain/money';

const props = defineProps<{ game: Game }>();

const leader = computed(() => {
  if (props.game.rounds.length === 0) return null;
  const [top] = sortByRank(computeStandings(props.game));
  return top ?? null;
});

const dateLabel = computed(() =>
  new Intl.DateTimeFormat('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' }).format(
    new Date(props.game.createdAt),
  ),
);

const roundsLabel = computed(() =>
  props.game.rounds.length === 0 ? 'chưa có vòng nào' : `${props.game.rounds.length} vòng`,
);
</script>

<template>
  <RouterLink
    :to="{ name: 'game', params: { id: game.id } }"
    class="card flex items-center gap-3 active:bg-ink-800"
  >
    <span class="min-w-0 flex-1">
      <span class="flex items-center gap-2">
        <span class="truncate font-bold text-ink-200">{{ game.name }}</span>
        <span
          v-if="game.status === 'finished'"
          class="shrink-0 rounded-md bg-ink-700 px-1.5 py-0.5 text-xs font-semibold text-ink-200"
        >
          đã xong
        </span>
      </span>

      <span class="mt-1 block text-sm text-ink-400">
        {{ game.players.length }} người · {{ roundsLabel }} · {{ dateLabel }}
      </span>

      <span v-if="leader" class="mt-1 block truncate text-sm">
        <span class="text-ink-400">Dẫn đầu: </span>
        <span class="font-semibold text-ink-200">{{ leader.name }}</span>
        <span class="ml-1 font-mono" :class="leader.total >= 0 ? 'text-gain-400' : 'text-loss-400'">
          {{ formatPoints(leader.total) }}
        </span>
      </span>
    </span>

    <svg class="size-5 shrink-0 text-ink-400" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M9 6l6 6-6 6"
        stroke="currentColor"
        stroke-width="2.5"
        stroke-linecap="round"
        stroke-linejoin="round"
      />
    </svg>
  </RouterLink>
</template>
