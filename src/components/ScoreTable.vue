<script setup lang="ts">
/**
 * Bảng chi tiết từng vòng.
 *
 * Trên điện thoại, một ván 4–6 người chắc chắn rộng hơn màn hình, nên bảng cuộn
 * ngang với cột "Vòng" dính bên trái và hàng tên người chơi dính bên trên —
 * không có hai thứ đó thì cuộn sang phải là mất dấu không biết số nào của ai.
 *
 * Hàng tên và hàng "Tổng" cũng dính theo chiều dọc. `position: sticky` chỉ dính
 * được vào vùng cuộn gần nhất, mà vùng đó chính là khung cuộn ngang này, nên
 * khung phải có chiều cao giới hạn — dính vào trang thì không làm được chừng nào
 * bảng còn nằm trong một khung cuộn ngang.
 *
 * Ô trống hiện "—" chứ không hiện 0: người không chơi vòng đó khác với người
 * chơi và được 0 điểm.
 */

import { computed, ref, watch } from 'vue';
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

/**
 * Cột của từng người kèm hạng hiện tại.
 *
 * Hạng đi theo tên ở hàng tiêu đề để biết ai đang dẫn mà không phải cuộn ngược
 * lên bảng xếp hạng. Thứ tự cột vẫn là thứ tự tham gia, nên đồng hạng không gộp
 * theo dòng như bảng xếp hạng được mà đánh dấu bằng `=` ngay trên con số.
 */
const columns = computed(() => {
  const byRank = new Map<number, number>();
  for (const standing of standings.value) {
    byRank.set(standing.rank, (byRank.get(standing.rank) ?? 0) + 1);
  }

  return props.game.players.map((player) => {
    const rank = standings.value.find((s) => s.playerId === player.id)?.rank ?? 0;
    return { player, rank, tied: (byRank.get(rank) ?? 0) > 1 };
  });
});

/** Chỉ hiện hàng "khởi đầu" khi có người bắt đầu khác 0 — nếu không thì nó chỉ là hàng số 0 vô nghĩa. */
const showInitialRow = computed(() => props.game.players.some((p) => p.initialScore !== 0));

/** Số hàng vòng nhìn thấy cùng lúc; nhiều hơn thì bảng cuộn dọc bên trong khung. */
const MAX_VISIBLE_ROUNDS = 8;

/** Chiều cao trần theo màn hình, để hàng tên và hàng tổng cùng nằm trong tầm nhìn. */
const VIEWPORT_LIMIT = 'calc(100dvh - 11rem)';

/**
 * Chiều cao tối đa của khung: thấp hơn giữa trần theo màn hình và đúng
 * `MAX_VISIBLE_ROUNDS` hàng vòng.
 *
 * Tính theo kích thước ô cố định (chữ `text-sm` cao 1.25rem + `py-2` = 2.25rem,
 * cộng viền trên 1px mỗi hàng thân) thay vì đo DOM. Hàng tên và hàng tổng vẽ mép
 * bằng box-shadow nên không tốn chiều cao. Hàng có ghi chú cao hơn, nên khi đó
 * số hàng nhìn thấy ít hơn 8, không bao giờ nhiều hơn.
 */
const maxHeight = computed(() => {
  if (props.game.rounds.length <= MAX_VISIBLE_ROUNDS) return VIEWPORT_LIMIT;
  const bodyRows = MAX_VISIBLE_ROUNDS + (showInitialRow.value ? 1 : 0);
  // Hàng tên + các hàng thân + hàng tổng, cộng viền 1px mỗi hàng thân và 2px viền khung.
  const rows = `calc(${bodyRows + 2} * 2.25rem + ${bodyRows + 2}px)`;
  return `min(${VIEWPORT_LIMIT}, ${rows})`;
});

const scrollBox = ref<HTMLElement | null>(null);

/**
 * Cuộn khung xuống vòng mới nhất.
 *
 * Giữa ván, thứ người ta cần soát là vòng vừa nhập, không phải vòng 1. Chạy khi
 * bảng hiện ra, khi mở ván khác, và khi số vòng đổi (vừa thêm, xoá hoặc hoàn tác
 * một vòng). Sửa điểm một vòng cũ không đổi số vòng nên không kéo khung đi mất
 * chỗ đang xem. `flush: 'post'` để đo chiều cao sau khi hàng mới đã được vẽ.
 */
watch(
  [() => props.game.id, () => props.game.rounds.length, scrollBox],
  () => {
    const box = scrollBox.value;
    if (box) box.scrollTop = box.scrollHeight;
  },
  { flush: 'post', immediate: true },
);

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
       nút dính đáy và header của trang khi cuộn.

       Chiều cao trần chừa chỗ cho header trang và thanh "Vòng mới" dính đáy. Bảng
       ngắn hơn trần thì không sinh thanh cuộn, và cuộn hết bảng thì trang cuộn
       tiếp như thường. -->
  <div
    ref="scrollBox"
    class="isolate overflow-auto overscroll-x-contain rounded-2xl border border-ink-700/70"
    :style="{ maxHeight }"
    data-testid="score-table-scroll"
  >
    <table class="w-full border-collapse text-sm">
      <caption class="sr-only">
        Điểm từng vòng của ván {{ game.name }}
      </caption>

      <thead>
        <!-- Viền của ô dính bị `border-collapse` bỏ qua khi cuộn, nên mép dưới
             hàng tên vẽ bằng box-shadow. -->
        <tr>
          <th
            scope="col"
            class="sticky top-0 left-0 z-30 bg-ink-800 px-3 py-2 text-left font-semibold text-ink-400 shadow-[0_1px_0_0_var(--color-ink-700)]"
          >
            Vòng
          </th>
          <th
            v-for="col in columns"
            :key="col.player.id"
            scope="col"
            class="sticky top-0 z-20 bg-ink-800 px-3 py-2 text-right font-semibold whitespace-nowrap text-ink-200 shadow-[0_1px_0_0_var(--color-ink-700)]"
          >
            {{ col.player.name
            }}<sup
              v-if="col.rank > 0"
              class="ml-0.5 font-mono text-[0.7em] tabular-nums"
              :class="col.rank === 1 && game.rounds.length > 0 ? 'text-brand-400' : 'text-ink-400'"
            >
              <span class="sr-only">
                {{ col.tied ? 'đồng hạng' : 'hạng' }} {{ col.rank }}
              </span>
              <span aria-hidden="true">{{ col.tied ? '=' : '' }}{{ col.rank }}</span>
            </sup>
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
        <tr>
          <th
            scope="row"
            class="sticky bottom-0 left-0 z-30 bg-ink-800 px-3 py-2 text-left text-ink-400 shadow-[0_-2px_0_0_var(--color-ink-700)]"
          >
            Tổng
          </th>
          <td
            v-for="standing in standings"
            :key="standing.playerId"
            class="sticky bottom-0 z-20 bg-ink-800 px-3 py-2 text-right font-mono font-bold tabular-nums shadow-[0_-2px_0_0_var(--color-ink-700)]"
            :class="standing.total >= 0 ? 'text-gain-400' : 'text-loss-400'"
          >
            {{ formatPoints(standing.total) }}
          </td>
        </tr>
      </tfoot>
    </table>
  </div>
</template>
