<script setup lang="ts">
/**
 * Quản lý người chơi của một ván đang dở.
 *
 * Tách thành màn hình riêng chứ không nhồi vào bảng điểm: thêm người và cho rời
 * ván là việc làm đôi lần trong một buổi, còn bảng điểm thì nhìn liên tục — đặt
 * chung sẽ làm màn hình chính rối thêm vì hai nút ít dùng.
 */

import { computed, onMounted, ref, watch } from 'vue';
import { useRoute } from 'vue-router';
import AppHeader from '../components/AppHeader.vue';
import NumberField from '../components/NumberField.vue';
import ConfirmAction from '../components/ConfirmAction.vue';
import {
  MAX_PLAYER_NAME_LENGTH,
  addPlayer,
  markPlayerLeft,
  rejoinPlayer,
  validateNewPlayer,
} from '../domain/gameOps';
import { formatNumber, formatPoints } from '../domain/money';
import { hasLeft } from '../domain/scoring';
import type { Player } from '../domain/types';
import { useActiveGameStore } from '../stores/activeGameStore';

const route = useRoute();
const active = useActiveGameStore();

function openFromRoute() {
  const id = route.params.id;
  if (typeof id === 'string') void active.open(id);
}

onMounted(openFromRoute);
watch(() => route.params.id, openFromRoute);

const newName = ref('');
const newInitialScore = ref<number | null>(0);
const addIssue = ref<string | null>(null);
const isWorking = ref(false);

/** Vòng mà người thêm bây giờ sẽ bắt đầu tham gia (đếm từ 1 cho người đọc). */
const joinRoundLabel = computed(() => (active.game?.rounds.length ?? 0) + 1);

const totals = computed(() => new Map(active.standings.map((s) => [s.playerId, s.total])));

function isGone(player: Player): boolean {
  return active.game ? hasLeft(player, active.game.rounds.length) : false;
}

async function add() {
  const game = active.game;
  if (!game) return;

  const input = { name: newName.value, initialScore: newInitialScore.value ?? 0 };
  const issue = validateNewPlayer(game, input);
  addIssue.value = issue;
  if (issue) return;

  isWorking.value = true;
  const saved = await active.apply(addPlayer(game, input));
  isWorking.value = false;

  if (saved) {
    newName.value = '';
    newInitialScore.value = 0;
  }
}

async function leave(player: Player) {
  const game = active.game;
  if (!game) return;
  await active.apply(markPlayerLeft(game, player.id));
}

async function rejoin(player: Player) {
  const game = active.game;
  if (!game) return;
  await active.apply(rejoinPlayer(game, player.id));
}
</script>

<template>
  <AppHeader title="Người chơi" :back-to="`/game/${route.params.id}`" />

  <main class="flex flex-1 flex-col gap-4 p-4">
    <p v-if="active.isLoading" class="text-sm text-ink-400">Đang mở ván…</p>
    <p v-else-if="active.notFound" class="card text-sm text-ink-400">Không tìm thấy ván này.</p>

    <template v-else-if="active.game">
      <ul class="flex flex-col gap-2">
        <li v-for="player in active.game.players" :key="player.id" class="card flex flex-col gap-3">
          <div class="flex items-center gap-3">
            <span class="min-w-0 flex-1">
              <span class="block truncate font-semibold text-ink-200">{{ player.name }}</span>
              <span class="block text-xs text-ink-400">
                khởi đầu {{ formatNumber(player.initialScore) }}
                <template v-if="player.joinedAtRound > 0">
                  · vào từ vòng {{ player.joinedAtRound + 1 }}
                </template>
                <template v-if="isGone(player)">
                  · đã rời sau vòng {{ (player.leftAfterRound ?? 0) + 1 }}
                </template>
              </span>
            </span>
            <span
              class="shrink-0 font-mono font-bold tabular-nums"
              :class="(totals.get(player.id) ?? 0) >= 0 ? 'text-gain-400' : 'text-loss-400'"
            >
              {{ formatPoints(totals.get(player.id) ?? 0) }}
            </span>
          </div>

          <button
            v-if="isGone(player)"
            type="button"
            class="btn btn-ghost w-full text-sm"
            @click="rejoin(player)"
          >
            Cho chơi lại
          </button>
          <ConfirmAction
            v-else
            label="Cho rời ván"
            :question="`${player.name} sẽ không xuất hiện từ vòng ${joinRoundLabel} trở đi. Điểm đã có vẫn giữ nguyên trong bảng, và có thể cho chơi lại sau.`"
            confirm-label="Cho rời ván"
            @confirm="leave(player)"
          />
        </li>
      </ul>

      <section class="card flex flex-col gap-3">
        <h2 class="font-bold text-ink-200">Thêm người chơi</h2>
        <p class="text-sm text-ink-400">
          Người mới sẽ tham gia từ vòng {{ joinRoundLabel }}. Các vòng trước không tính cho họ.
        </p>

        <input
          v-model="newName"
          type="text"
          class="field"
          :class="addIssue ? 'border-loss-500' : ''"
          :maxlength="MAX_PLAYER_NAME_LENGTH"
          placeholder="Tên người chơi"
          autocomplete="off"
          aria-label="Tên người chơi mới"
        />

        <div class="flex items-center gap-2">
          <span class="w-28 shrink-0 text-sm text-ink-400">Điểm khởi đầu</span>
          <NumberField
            v-model="newInitialScore"
            sign-toggle
            class="flex-1"
            aria-label="Điểm khởi đầu của người chơi mới"
          />
        </div>

        <p v-if="addIssue" class="text-sm text-loss-400">{{ addIssue }}</p>
        <p v-if="active.error" class="text-sm text-loss-400">{{ active.error }}</p>

        <button type="button" class="btn btn-primary" :disabled="isWorking" @click="add">
          {{ isWorking ? 'Đang thêm…' : '+ Thêm vào ván' }}
        </button>
      </section>
    </template>
  </main>
</template>
