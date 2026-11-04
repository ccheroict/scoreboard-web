<script setup lang="ts">
/**
 * Lịch sử: toàn bộ ván đã kết thúc.
 *
 * Trang chủ chỉ hiện vài ván đã xong gần nhất để phần "đang chơi" không bị đẩy
 * xuống. Màn hình này là chỗ xem hết, cho nhóm chơi hàng tuần suốt cả năm.
 */

import { onMounted } from 'vue';
import AppHeader from '../components/AppHeader.vue';
import GameCard from '../components/GameCard.vue';
import { useGamesStore } from '../stores/gamesStore';

const games = useGamesStore();

onMounted(() => {
  if (!games.isLoaded) void games.load();
});
</script>

<template>
  <AppHeader title="Ván đã xong" back-to="/" />

  <main class="flex flex-1 flex-col gap-3 p-4">
    <p v-if="games.isLoading && !games.isLoaded" class="text-sm text-ink-400">Đang mở sổ…</p>

    <p v-else-if="games.finishedGames.length === 0" class="card text-sm text-ink-400">
      Chưa có ván nào kết thúc. Khi chơi xong một ván, bấm “Kết thúc ván” ở bảng điểm để chốt lại.
    </p>

    <GameCard v-for="game in games.finishedGames" :key="game.id" :game="game" />
  </main>
</template>
