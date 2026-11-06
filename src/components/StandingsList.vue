<script setup lang="ts">
/**
 * Bảng xếp hạng — phần trên của bảng điểm.
 *
 * Đây là thứ người ta nhìn vào giữa ván, nên nó đứng trước bảng chi tiết và
 * không cần cuộn ngang.
 */

import { computed } from 'vue';
import type { Game, PlayerStanding } from '../domain/types';
import { formatPoints } from '../domain/money';
import { hasLeft } from '../domain/scoring';

const props = defineProps<{
  game: Game;
  /** Đã sắp theo hạng (xem `sortByRank`); thứ tự này quyết định cách gộp đồng hạng. */
  standings: PlayerStanding[];
}>();

/**
 * Đánh dấu dòng nào là người đồng hạng thứ hai trở đi trong cùng một nhóm.
 *
 * Người bằng điểm thì cùng hạng, nên lặp lại con số ở mọi dòng làm bảng trông
 * như bị trùng dòng — "có hai người số 8". Chỉ dòng đầu của nhóm hiện số, các
 * dòng sau hiện dấu `=`, nên vẫn đọc ra là đồng hạng mà không có hai số giống
 * nhau xếp liền.
 */
const rows = computed(() =>
  props.standings.map((standing, index) => ({
    standing,
    // Dòng đầu không có dòng trên: `standings[-1]` là `undefined`, so ra false.
    tiedWithAbove: props.standings[index - 1]?.rank === standing.rank,
  })),
);

/** Âm đỏ, 0 vàng, dương xanh — dấu +/- vẫn hiện nên không chỉ dựa vào màu. */
function scoreColor(total: number): string {
  if (total < 0) return 'text-score-neg';
  if (total > 0) return 'text-score-pos';
  return 'text-score-zero';
}

/** Người đã rời ván vẫn nằm trong bảng, nhưng được ghi rõ là đã rời. */
function isGone(playerId: string): boolean {
  const player = props.game.players.find((p) => p.id === playerId);
  return player ? hasLeft(player, props.game.rounds.length) : false;
}
</script>

<template>
  <ul class="flex flex-col gap-2">
    <li
      v-for="row in rows"
      :key="row.standing.playerId"
      class="card flex items-center gap-3"
      :class="row.standing.rank === 1 && game.rounds.length > 0 ? 'border-brand-500/50' : ''"
    >
      <span
        class="w-7 shrink-0 text-center text-lg font-bold"
        :class="row.standing.rank === 1 && game.rounds.length > 0 ? 'text-brand-400' : 'text-ink-400'"
      >
        <template v-if="row.tiedWithAbove">
          <span aria-hidden="true">=</span>
          <span class="sr-only">Đồng hạng {{ row.standing.rank }}</span>
        </template>
        <template v-else>{{ row.standing.rank }}</template>
      </span>

      <span class="min-w-0 flex-1">
        <span class="block truncate font-semibold text-ink-200">
          {{ row.standing.name }}
          <span v-if="isGone(row.standing.playerId)" class="text-sm font-normal text-ink-400">
            (đã rời)
          </span>
        </span>
        <span class="block text-xs text-ink-400">
          {{ row.standing.roundsPlayed }} vòng · khởi đầu {{ row.standing.initialScore }}
        </span>
      </span>

      <span class="shrink-0 text-right">
        <span
          class="block font-mono text-xl font-bold tabular-nums"
          :class="scoreColor(row.standing.total)"
        >
          {{ formatPoints(row.standing.total) }}
        </span>
      </span>
    </li>
  </ul>
</template>
