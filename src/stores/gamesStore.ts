/**
 * Danh sách ván chơi của tài khoản đang dùng.
 *
 * Đây là **đường ghi duy nhất** của app: mọi thay đổi trên một ván, dù xuất
 * phát từ màn hình nào, đều đi qua `save()`. Nhờ vậy danh sách trên trang chủ
 * và ván đang mở không bao giờ nói hai điều khác nhau — một loại lỗi rất khó
 * tìm khi mỗi màn hình tự ghi xuống đĩa theo cách của nó.
 */

import { defineStore } from 'pinia';
import { computed, ref, watch } from 'vue';
import type { Game } from '../domain/types';
import { createGame, validateNewGame, type NewGameInput } from '../domain/gameOps';
import { GameDataError } from '../domain/schema';
import * as repo from '../infra/gameRepo';
import type { BrokenRecord } from '../infra/gameRepo';
import { useAuthStore } from './authStore';

function describeError(error: unknown): string {
  if (error instanceof GameDataError) return error.message;
  if (error instanceof Error) return `Không truy cập được dữ liệu trong máy: ${error.message}`;
  return 'Không truy cập được dữ liệu trong máy.';
}

export const useGamesStore = defineStore('games', () => {
  const auth = useAuthStore();

  const games = ref<Game[]>([]);
  /** Bản ghi không đọc được, để hiện cảnh báo thay vì im lặng làm mất ván. */
  const broken = ref<BrokenRecord[]>([]);
  const isLoading = ref(false);
  const error = ref<string | null>(null);
  /** Đã nạp xong lần đầu hay chưa, để trang chủ không nháy "chưa có ván nào". */
  const isLoaded = ref(false);

  const activeGames = computed(() => games.value.filter((g) => g.status === 'active'));
  const finishedGames = computed(() => games.value.filter((g) => g.status === 'finished'));

  /** Nạp lại danh sách của tài khoản hiện tại. */
  async function load(): Promise<void> {
    isLoading.value = true;
    error.value = null;

    try {
      const result = await repo.listGames(auth.ownerKey);
      games.value = result.games;
      broken.value = result.broken;
      isLoaded.value = true;
    } catch (cause) {
      error.value = describeError(cause);
    } finally {
      isLoading.value = false;
    }
  }

  /** Thay bản ghi tương ứng trong danh sách đang giữ, hoặc thêm mới. */
  function mergeIntoList(game: Game): void {
    const index = games.value.findIndex((g) => g.id === game.id);
    if (index === -1) {
      games.value = [game, ...games.value];
    } else {
      const next = [...games.value];
      next[index] = game;
      games.value = next;
    }
  }

  /**
   * Lưu một ván và cập nhật danh sách trong bộ nhớ.
   *
   * @returns ván đã được chuẩn hoá khi lưu thành công, `null` khi thất bại
   *          (lý do nằm ở `error`).
   */
  async function save(game: Game): Promise<Game | null> {
    error.value = null;
    try {
      const saved = await repo.saveGame(game);
      mergeIntoList(saved);
      return saved;
    } catch (cause) {
      error.value = describeError(cause);
      return null;
    }
  }

  /**
   * Lập ván mới từ form.
   *
   * Form đã tự kiểm trước khi gọi, nhưng kiểm lại ở đây vì store là nơi duy
   * nhất chắc chắn mọi lối vào đều đi qua.
   */
  async function create(input: Omit<NewGameInput, 'ownerKey'>): Promise<Game | null> {
    const full: NewGameInput = { ...input, ownerKey: auth.ownerKey };

    const issues = validateNewGame(full);
    if (issues.length > 0) {
      error.value = issues[0]!.message;
      return null;
    }

    return save(createGame(full));
  }

  async function remove(id: string): Promise<boolean> {
    error.value = null;
    try {
      await repo.deleteGame(id);
      games.value = games.value.filter((g) => g.id !== id);
      return true;
    } catch (cause) {
      error.value = describeError(cause);
      return false;
    }
  }

  /**
   * Lấy một ván theo mã, ưu tiên bản đang giữ trong bộ nhớ.
   *
   * Đọc lại từ đĩa khi chưa có trong danh sách — tình huống xảy ra khi người
   * dùng mở trực tiếp một đường dẫn sâu, ví dụ từ màn hình chính của điện thoại.
   */
  async function fetchGame(id: string): Promise<Game | null> {
    const cached = games.value.find((g) => g.id === id);
    if (cached) return cached;

    error.value = null;
    try {
      return await repo.getGame(id);
    } catch (cause) {
      error.value = describeError(cause);
      return null;
    }
  }

  /** Quên danh sách đang giữ, dùng khi đổi tài khoản. */
  function reset(): void {
    games.value = [];
    broken.value = [];
    isLoaded.value = false;
    error.value = null;
  }

  /**
   * Đổi tài khoản thì nạp lại danh sách.
   *
   * Đặt ở đây chứ không ở `authStore` để quan hệ một chiều: store dữ liệu biết
   * về danh tính, còn danh tính không cần biết gì về dữ liệu. Nhờ vậy mọi lối
   * đổi tài khoản — đăng nhập, đăng xuất, gộp dữ liệu khách — đều dẫn tới một
   * lần nạp lại, không phải nhớ gọi tay ở từng chỗ.
   */
  watch(
    () => auth.ownerKey,
    () => {
      reset();
      void load();
    },
  );

  return {
    games,
    broken,
    isLoading,
    isLoaded,
    error,
    activeGames,
    finishedGames,
    load,
    save,
    create,
    remove,
    fetchGame,
    reset,
  };
});
