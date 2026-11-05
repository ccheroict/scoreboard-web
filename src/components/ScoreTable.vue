<script setup lang="ts">
/**
 * Bảng chi tiết từng vòng.
 *
 * Trên điện thoại, một ván 4–6 người chắc chắn rộng hơn màn hình, nên bảng cuộn
 * ngang với cột "Vòng" dính bên trái và hàng tên người chơi dính bên trên —
 * không có hai thứ đó thì cuộn sang phải là mất dấu không biết số nào của ai.
 *
 * Ô trống hiện "—" chứ không hiện 0: người không chơi vòng đó khác với người
 * chơi và được 0 điểm.
 */

import { computed } from 'vue';
import type { Game, Round } from '../domain/types';
import { computeStandings, playsInRound } from '../domain/scoring';
import { formatNumber, formatPoints } from '../domain/money';

const props = defineProps<{
  game: Game;
  /** Cho bấm vào một hàng để sửa vòng đó. */
  editable?: boolean;
}>();

const emit = defineEmits<{ edit: [Round] }>();

const standings = computed(() => computeStandings(props.game));

/** Chỉ hiện hàng "khởi đầu" khi có người bắt đầu khác 0 — nếu không thì nó chỉ là hàng số 0 vô nghĩa. */
const showInitialRow = computed(() => props.game.players.some((p) => p.initialScore !== 0));

function cellFor(round: Round, playerId: string): { text: string; tone: 'gain' | 'loss' | 'none' } {
  const points = round.entries[playerId];

  if (points === undefined) {
    const player = props.game.players.find((p) => p.id === playerId);
    // Phân biệt "chưa vào ván / đã rời" với "có mặt nhưng không được ghi điểm":
    // cả hai đều hiện gạch ngang, nhưng trường hợp sau có thể là nhập thiếu.
    const absent = player ? !playsInRound(player, round.index) : true;
    return { text: absent ? '' : '—', tone: 'none' };
  }

  return {
    text: formatPoints(points),
    tone: points > 0 ? 'gain' : points < 0 ? 'loss' : 'none',
  };
}

const toneClass = {
  gain: 'text-gain-400',
  loss: 'text-loss-400',
  none: 'text-ink-400',
} as const;
</script>

<template>
  <!-- `isolate` tạo stacking context riêng: z-index của cột tên dính trái chỉ
       có nghĩa bên trong bảng. Thiếu nó, ô "Tổng" (z-10/z-20) nổi lên trên thanh
       nút dính đáy và header của trang khi cuộn. -->
  <div class="isolate overflow-x-auto rounded-2xl border border-ink-700/70">
    <table class="w-full border-collapse text-sm">
      <caption class="sr-only">
        Điểm từng vòng của ván {{ game.name }}
      </caption>

      <thead>
        <tr>
          <th
            scope="col"
            class="sticky left-0 z-20 bg-ink-800 px-3 py-2 text-left font-semibold text-ink-400"
          >
            Vòng
          </th>
          <th
            v-for="player in game.players"
            :key="player.id"
            scope="col"
            class="bg-ink-800 px-3 py-2 text-right font-semibold whitespace-nowrap text-ink-200"
          >
            {{ player.name }}
          </th>
        </tr>
      </thead>

      <tbody>
        <tr v-if="showInitialRow" class="border-t border-ink-800">
          <th scope="row" class="sticky left-0 z-10 bg-ink-900 px-3 py-2 text-left text-ink-400">
            Khởi đầu
          </th>
          <td
            v-for="player in game.players"
            :key="player.id"
            class="bg-ink-900 px-3 py-2 text-right font-mono text-ink-400 tabular-nums"
          >
            {{ formatNumber(player.initialScore) }}
          </td>
        </tr>

        <tr
          v-for="round in game.rounds"
          :key="round.id"
          class="border-t border-ink-800"
          :class="editable ? 'cursor-pointer active:bg-ink-800' : ''"
          @click="editable && emit('edit', round)"
        >
          <th
            scope="row"
            class="sticky left-0 z-10 bg-ink-900 px-3 py-2 text-left font-normal whitespace-nowrap text-ink-400"
          >
            {{ round.index + 1 }}
            <span v-if="round.note" class="block max-w-24 truncate text-xs text-ink-400/70">
              {{ round.note }}
            </span>
          </th>
          <td
            v-for="player in game.players"
            :key="player.id"
            class="bg-ink-900 px-3 py-2 text-right font-mono tabular-nums"
            :class="toneClass[cellFor(round, player.id).tone]"
          >
            {{ cellFor(round, player.id).text }}
          </td>
        </tr>

        <tr v-if="game.rounds.length === 0" class="border-t border-ink-800">
          <td
            :colspan="game.players.length + 1"
            class="bg-ink-900 px-3 py-6 text-center text-ink-400"
          >
            Chưa có vòng nào.
          </td>
        </tr>
      </tbody>

      <tfoot>
        <tr class="border-t-2 border-ink-700">
          <th scope="row" class="sticky left-0 z-10 bg-ink-800 px-3 py-2 text-left text-ink-400">
            Tổng
          </th>
          <td
            v-for="standing in standings"
            :key="standing.playerId"
            class="bg-ink-800 px-3 py-2 text-right font-mono font-bold tabular-nums"
            :class="standing.total >= 0 ? 'text-gain-400' : 'text-loss-400'"
          >
            {{ formatPoints(standing.total) }}
          </td>
        </tr>
      </tfoot>
    </table>
  </div>
</template>
