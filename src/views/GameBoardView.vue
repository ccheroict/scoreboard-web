<script setup lang="ts">
/**
 * Bảng điểm của một ván.
 *
 * Hai tầng thông tin, theo đúng thứ tự người ta cần: xếp hạng trước (ai đang
 * thắng), bảng chi tiết từng vòng sau (để soát lại và để sửa).
 *
 * Ván đã chốt chuyển sang chỉ đọc: không nhập vòng mới, không sửa vòng cũ. Đó là
 * ý nghĩa của việc "kết thúc ván" — nhưng vẫn mở lại được, vì bấm nhầm thì không
 * có cách nào khác để sửa.
 */

import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import AppHeader from '../components/AppHeader.vue';
import ConfirmDialog from '../components/ConfirmDialog.vue';
import ScoreTable from '../components/ScoreTable.vue';
import StandingsList from '../components/StandingsList.vue';
import { DEFAULT_POINT_STEP, setFlagHolder } from '../domain/gameOps';
import { scoreboardToText } from '../domain/report';
import type { Round } from '../domain/types';
import { shareText } from '../infra/share';
import { useActiveGameStore } from '../stores/activeGameStore';

const route = useRoute();
const router = useRouter();
const active = useActiveGameStore();

function openFromRoute() {
  const id = route.params.id;
  if (typeof id === 'string') void active.open(id);
}

onMounted(openFromRoute);
watch(() => route.params.id, openFromRoute);

/** Nhắc lại luật của ván, vì nó được chọn một lần lúc lập ván rồi quên mất. */
const rulesLabel = computed(() => {
  const game = active.game;
  if (!game) return '';

  const parts = [game.zeroSum ? 'tổng mỗi vòng = 0' : 'không ràng buộc tổng vòng'];
  parts.push(game.scoreOrder === 'high-to-low' ? 'điểm cao xếp trước' : 'điểm thấp xếp trước');
  // Bước 1 là mặc định và không đáng nhắc; bước khác thì có, vì nó đổi hẳn cách
  // nhập điểm và được chọn một lần lúc lập ván rồi dễ quên.
  if (game.pointStep !== DEFAULT_POINT_STEP) {
    parts.push(`bước ${game.pointStep} điểm`);
  }
  return parts.join(' · ');
});

/** Đang hỏi xác nhận kết thúc ván. */
const confirmingFinish = ref(false);
async function finishGame() {
  confirmingFinish.value = false;
  await active.finish();
}
/**
 * Thay đổi người cầm cờ đang chờ xác nhận.
 *
 * Đổi cờ làm đổi người bị dồn điểm ở mọi vòng nhập sau đó, nên không áp dụng ngay
 * khi bấm: một lần chạm nhầm trên màn hình điện thoại sẽ lặng lẽ đổi ai nhận điểm.
 */

const pendingFlag = ref<{ playerId: string | null } | null>(null);
function playerName(playerId: string | null): string {
  return active.game?.players.find((p) => p.id === playerId)?.name ?? '';
}
const flagQuestion = computed(() => {
  const game = active.game;
  const pending = pendingFlag.value;
  if (!game || !pending) return '';
  if (pending.playerId === null) {
    return `Bỏ cờ của ${playerName(game.flagHolderId ?? null)}? Từ vòng nhập tới, không ai tự nhận phần điểm còn lại nữa.`;
  }
  const from = game.flagHolderId ? ` thay cho ${playerName(game.flagHolderId)}` : '';
  return `Giao cờ cho ${playerName(pending.playerId)}${from}? Từ vòng nhập tới, ${playerName(pending.playerId)} tự nhận phần điểm còn lại. Các vòng đã lưu giữ nguyên.`;
});
function changeFlagHolder(playerId: string | null) {
  if (!active.game || active.isReadOnly) return;
  pendingFlag.value = { playerId };
}
async function confirmFlagChange() {
  const pending = pendingFlag.value;
  pendingFlag.value = null;
  if (!active.game || !pending || active.isReadOnly) return;
  await active.apply(setFlagHolder(active.game, pending.playerId));
}
function editRound(round: Round) {
  if (!active.game || active.isReadOnly) return;
  void router.push({
    name: 'round-edit',
    params: { id: active.game.id, roundId: round.id },
  });
}

/**
 * Hẹn giờ ẩn dải hoàn tác.
 *
 * Mười giây: đủ để đọc và quyết định, nhưng không để một dải che nút chính của
 * màn hình mãi mãi.
 */
const UNDO_VISIBLE_MS = 10_000;
let undoTimer: ReturnType<typeof setTimeout> | undefined;

watch(
  () => active.undoLabel,
  (label) => {
    clearTimeout(undoTimer);
    if (label) undoTimer = setTimeout(() => active.clearUndo(), UNDO_VISIBLE_MS);
  },
);

onBeforeUnmount(() => clearTimeout(undoTimer));

async function undo() {
  clearTimeout(undoTimer);
  await active.undoDelete();
}

/** Thông báo sau khi chia sẻ, để người dùng biết chuyện gì đã xảy ra. */
const shareNotice = ref<string | null>(null);
/** Văn bản hiện ra cho người dùng tự chọn khi không chia sẻ/sao chép được. */
const shareFallbackText = ref<string | null>(null);

async function share() {
  const game = active.game;
  if (!game) return;

  const text = scoreboardToText(game);
  const outcome = await shareText(text, game.name);

  shareFallbackText.value = outcome === 'unavailable' ? text : null;
  shareNotice.value =
    outcome === 'copied'
      ? 'Đã sao chép bảng điểm. Dán vào Zalo là xong.'
      : outcome === 'shared'
        ? null
        : 'Trình duyệt này không cho sao chép tự động. Hãy chọn và copy đoạn dưới đây.';
}
</script>

<template>
  <AppHeader :title="active.game?.name ?? 'Bảng điểm'" back-to="/">
    <template v-if="active.game" #actions>
      <RouterLink
        :to="{ name: 'game-players', params: { id: active.game.id } }"
        class="btn btn-ghost px-3 text-sm"
      >
        Người chơi
      </RouterLink>
    </template>
  </AppHeader>

  <main class="flex flex-1 flex-col gap-4 p-4">
    <p v-if="active.isLoading" class="text-sm text-ink-400">Đang mở ván…</p>

    <p v-else-if="active.notFound" class="card text-sm text-ink-400">
      Không tìm thấy ván này. Có thể nó đã bị xoá trên máy.
    </p>

    <p v-else-if="active.error" class="card border-loss-500/40 text-sm text-loss-400">
      {{ active.error }}
    </p>

    <template v-else-if="active.game">
      <div class="flex items-baseline justify-between gap-2 px-1">
        <p class="text-xs text-ink-400">{{ rulesLabel }}</p>
        <p v-if="active.isReadOnly" class="text-xs font-semibold text-warn-400">Ván đã kết thúc</p>
      </div>

      <StandingsList
        :game="active.game"
        :standings="active.ranked"
        :flag-selectable="!active.isReadOnly"
        @update:flag-holder="changeFlagHolder"
      />
      <ConfirmDialog
        v-if="pendingFlag"
        :title="pendingFlag.playerId === null ? 'Bỏ cờ' : 'Giao cờ'"
        :message="flagQuestion"
        confirm-label="Xác nhận"
        @confirm="confirmFlagChange"
        @cancel="pendingFlag = null"
      />
      <p
        v-if="active.game.zeroSum && !active.isReadOnly"
        class="-mt-2 px-1 text-xs text-ink-400"
      >
        Chọn nút tròn để giao cờ: người cầm cờ luôn nhận phần điểm còn lại của vòng.
      </p>

      <section class="flex flex-col gap-2">
        <h2 class="px-1 text-sm font-semibold tracking-wide text-ink-400 uppercase">
          Chi tiết từng vòng
        </h2>
        <ScoreTable :game="active.game" :editable="!active.isReadOnly" @edit="editRound" />
        <p v-if="active.game.rounds.length > 0 && !active.isReadOnly" class="px-1 text-xs text-ink-400">
          Bấm vào một vòng để sửa hoặc xoá.
        </p>
      </section>

      <section class="flex flex-col gap-2">
        <button type="button" class="btn btn-ghost" @click="share">Chia sẻ bảng điểm</button>

        <p v-if="shareNotice" class="px-1 text-sm text-ink-400">{{ shareNotice }}</p>
        <textarea
          v-if="shareFallbackText"
          :value="shareFallbackText"
          readonly
          rows="8"
          class="field py-2 font-mono text-xs"
          aria-label="Bảng điểm dạng văn bản"
        />

        <button
          v-if="!active.isReadOnly"
          type="button"
          class="btn btn-danger"
          @click="confirmingFinish = true"
        >
          Kết thúc ván
        </button>
        <button v-else type="button" class="btn btn-ghost" @click="active.reopen()">
          Mở lại ván
        </button>
      </section>
    </template>
  </main>

  <ConfirmDialog
    v-if="confirmingFinish"
    title="Kết thúc ván?"
    message="Ván sẽ chuyển sang chỉ đọc: không nhập thêm vòng và không sửa vòng cũ. Mở lại được bất cứ lúc nào."
    confirm-label="Kết thúc ván"
    danger
    @confirm="finishGame"
    @cancel="confirmingFinish = false"
  />  <!-- Dải hoàn tác sau khi xoá vòng. Tự biến mất sau một lúc, vì nó che mất nút
       "Vòng mới" ở đáy màn hình. -->
  <div v-if="active.undoLabel" class="sticky bottom-0 px-4">
    <div class="card flex items-center gap-3 border-warn-400/40 py-3">
      <span class="min-w-0 flex-1 text-sm text-ink-200">{{ active.undoLabel }}</span>
      <button type="button" class="btn btn-ghost shrink-0 px-3 text-sm" @click="undo">
        Hoàn tác
      </button>
    </div>
  </div>

  <div
    v-if="active.game && !active.isReadOnly"
    class="pb-safe sticky bottom-0 bg-gradient-to-t from-ink-950 via-ink-950 to-transparent p-4"
  >
    <RouterLink
      :to="{ name: 'round-new', params: { id: active.game.id } }"
      class="btn btn-primary w-full"
    >
      + Vòng mới
    </RouterLink>
  </div>
</template>
