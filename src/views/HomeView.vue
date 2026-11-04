<script setup lang="ts">
/**
 * Trang chủ: danh sách ván chơi.
 *
 * Ván đang chơi xếp trước ván đã xong, vì lý do mở app gần như luôn là "tiếp
 * tục ván đang dở".
 */

import { computed, onMounted } from 'vue';
import AppHeader from '../components/AppHeader.vue';
import GameCard from '../components/GameCard.vue';
import { useAuthStore } from '../stores/authStore';
import { useGamesStore } from '../stores/gamesStore';

const auth = useAuthStore();
const games = useGamesStore();

/**
 * Chỉ hiện vài ván đã xong gần nhất.
 *
 * Với nhóm chơi hàng tuần, danh sách đầy đủ sẽ đẩy phần "đang chơi" ra khỏi màn
 * hình — mà đó mới là lý do chính người ta mở app. Phần còn lại nằm ở trang
 * lịch sử.
 */
const RECENT_FINISHED_LIMIT = 3;
const recentFinished = computed(() => games.finishedGames.slice(0, RECENT_FINISHED_LIMIT));

onMounted(() => {
  void games.load();
});
</script>

<template>
  <AppHeader title="Sổ Điểm">
    <template #actions>
      <RouterLink
        :to="{ name: 'account' }"
        class="btn btn-ghost min-w-touch px-1"
        :aria-label="`Tài khoản: ${auth.label}`"
      >
        <img
          v-if="auth.picture"
          :src="auth.picture"
          alt=""
          class="size-8 rounded-full"
          referrerpolicy="no-referrer"
        />
        <span
          v-else
          class="flex size-8 items-center justify-center rounded-full bg-ink-700 text-sm font-bold"
          aria-hidden="true"
        >
          {{ auth.label.slice(0, 1).toUpperCase() }}
        </span>
      </RouterLink>
    </template>
  </AppHeader>

  <main class="flex flex-1 flex-col gap-3 p-4 pb-28">
    <p v-if="games.isLoading && !games.isLoaded" class="text-sm text-ink-400">Đang mở sổ…</p>

    <p v-if="games.error" class="card border-loss-500/40 text-sm text-loss-400">
      {{ games.error }}
    </p>

    <!-- Bản ghi hỏng: báo cho người dùng biết là có ván không đọc được, thay vì
         để nó im lặng biến mất khỏi danh sách. -->
    <p v-if="games.broken.length > 0" class="card border-warn-400/40 text-sm text-warn-400">
      Có {{ games.broken.length }} ván không đọc được và đã bị bỏ qua.
      <span class="mt-1 block text-ink-400">{{ games.broken[0]?.reason }}</span>
    </p>

    <template v-if="games.isLoaded && games.games.length === 0">
      <div class="card mt-8 text-center">
        <h2 class="text-base font-bold text-ink-200">Chưa có ván nào</h2>
        <p class="mt-1 text-sm text-ink-400">
          Bấm “Ván mới” để lập ván đầu tiên. Dữ liệu được lưu ngay trên máy này và dùng được cả khi
          không có mạng.
        </p>
      </div>
    </template>

    <template v-else>
      <section v-if="games.activeGames.length > 0" class="flex flex-col gap-3">
        <h2 class="px-1 text-sm font-semibold tracking-wide text-ink-400 uppercase">Đang chơi</h2>
        <GameCard v-for="game in games.activeGames" :key="game.id" :game="game" />
      </section>

      <section v-if="games.finishedGames.length > 0" class="mt-4 flex flex-col gap-3">
        <h2 class="px-1 text-sm font-semibold tracking-wide text-ink-400 uppercase">Đã xong</h2>
        <GameCard v-for="game in recentFinished" :key="game.id" :game="game" />
        <RouterLink
          v-if="games.finishedGames.length > recentFinished.length"
          :to="{ name: 'history' }"
          class="btn btn-ghost text-sm"
        >
          Xem tất cả {{ games.finishedGames.length }} ván đã xong
        </RouterLink>
      </section>
    </template>
  </main>

  <!-- Nút chính nằm dính đáy màn hình, trong tầm ngón tay cái. -->
  <div class="pb-safe sticky bottom-0 bg-gradient-to-t from-ink-950 via-ink-950 to-transparent p-4">
    <RouterLink :to="{ name: 'new-game' }" class="btn btn-primary w-full">+ Ván mới</RouterLink>
  </div>
</template>
