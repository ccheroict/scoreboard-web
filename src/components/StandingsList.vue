<script setup lang="ts">
/**
 * Bảng xếp hạng — phần trên của bảng điểm.
 *
 * Đây là thứ người ta nhìn vào giữa ván, nên nó đứng trước bảng chi tiết và
 * không cần cuộn ngang.
 */

import type { Game, PlayerStanding } from '../domain/types';
import { formatPoints } from '../domain/money';
import { hasLeft } from '../domain/scoring';

const props = defineProps<{
  game: Game;
  standings: PlayerStanding[];
}>();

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
      v-for="standing in standings"
      :key="standing.playerId"
      class="card flex items-center gap-3"
      :class="standing.rank === 1 && game.rounds.length > 0 ? 'border-brand-500/50' : ''"
    >
      <span
        class="w-7 shrink-0 text-center text-lg font-bold"
        :class="standing.rank === 1 && game.rounds.length > 0 ? 'text-brand-400' : 'text-ink-400'"
      >
        {{ standing.rank }}
      </span>

      <span class="min-w-0 flex-1">
        <span class="block truncate font-semibold text-ink-200">
          {{ standing.name }}
          <span v-if="isGone(standing.playerId)" class="text-sm font-normal text-ink-400">
            (đã rời)
          </span>
        </span>
        <span class="block text-xs text-ink-400">
          {{ standing.roundsPlayed }} vòng · khởi đầu {{ standing.initialScore }}
        </span>
      </span>

      <span class="shrink-0 text-right">
        <span
          class="block font-mono text-xl font-bold tabular-nums"
          :class="scoreColor(standing.total)"
        >
          {{ formatPoints(standing.total) }}
        </span>
      </span>
    </li>
  </ul>
</template>
