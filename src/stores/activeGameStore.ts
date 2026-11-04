/**
 * Ván đang mở trên màn hình.
 *
 * Tách khỏi `gamesStore` vì hai thứ trả lời hai câu hỏi khác nhau: "tôi có
 * những ván nào" và "ván này đang thế nào". Nhưng mọi thao tác ghi ở đây đều
 * gọi lại `gamesStore.save`, nên vẫn chỉ có đúng một đường ghi xuống đĩa và
 * danh sách trang chủ tự cập nhật theo.
 *
 * Tổng điểm và xếp hạng là `computed`, không phải state: chúng được tính lại từ
 * ván mỗi khi ván đổi, nên không thể có chuyện bảng điểm hiển thị số cũ sau khi
 * sửa một vòng (N4).
 */

import { defineStore } from 'pinia';
import { computed, ref } from 'vue';
import type { Game } from '../domain/types';
import { computeStandings, sortByRank } from '../domain/scoring';
import { finishGame, removeRound, reopenGame } from '../domain/gameOps';
import { useGamesStore } from './gamesStore';

export const useActiveGameStore = defineStore('activeGame', () => {
  const game = ref<Game | null>(null);
  const isLoading = ref(false);
  const error = ref<string | null>(null);
  /** Phân biệt "chưa nạp" với "ván này không tồn tại" để hiện đúng thông báo. */
  const notFound = ref(false);

  const standings = computed(() => (game.value ? computeStandings(game.value) : []));
  /** Cùng dữ liệu nhưng sắp theo hạng, dùng cho bảng xếp hạng. */
  const ranked = computed(() => sortByRank(standings.value));

  /** Mở một ván theo mã. Gọi lại với cùng mã thì nạp lại từ đầu. */
  async function open(id: string): Promise<Game | null> {
    isLoading.value = true;
    error.value = null;
    notFound.value = false;

    const games = useGamesStore();
    const found = await games.fetchGame(id);

    if (!found) {
      game.value = null;
      notFound.value = games.error === null;
      error.value = games.error;
    } else {
      game.value = found;
    }

    isLoading.value = false;
    return found;
  }

  /**
   * Lưu một phiên bản mới của ván.
   *
   * Chỉ cập nhật ván trên màn hình **sau khi** ghi xuống đĩa thành công. Ngược
   * lại thì màn hình sẽ hiện một thay đổi mà lần mở sau không còn.
   */
  async function apply(next: Game): Promise<Game | null> {
    const games = useGamesStore();
    const saved = await games.save(next);

    if (saved) {
      game.value = saved;
      error.value = null;
    } else {
      error.value = games.error;
    }
    return saved;
  }

  /**
   * Bản ván ngay trước lần xoá vòng gần nhất, để hoàn tác được.
   *
   * Giữ cả ván chứ không giữ riêng vòng bị xoá: xoá vòng còn kéo theo việc đánh
   * lại số vòng và dịch mốc tham gia của người chơi, nên khôi phục bằng cách ghi
   * lại nguyên trạng là cách duy nhất chắc chắn đúng.
   */
  const undoSnapshot = ref<Game | null>(null);
  /** Mô tả việc vừa làm, để hiện trên dải hoàn tác. */
  const undoLabel = ref<string | null>(null);

  /** Xoá một vòng, giữ lại bản cũ để hoàn tác. */
  async function deleteRound(roundId: string): Promise<Game | null> {
    const current = game.value;
    if (!current) return null;

    const round = current.rounds.find((r) => r.id === roundId);
    if (!round) return null;

    const saved = await apply(removeRound(current, roundId));
    if (saved) {
      undoSnapshot.value = current;
      undoLabel.value = `Đã xoá vòng ${round.index + 1}.`;
    }
    return saved;
  }

  /** Ghi lại bản trước khi xoá. */
  async function undoDelete(): Promise<Game | null> {
    const snapshot = undoSnapshot.value;
    if (!snapshot) return null;

    const saved = await apply({ ...snapshot, updatedAt: Date.now() });
    if (saved) clearUndo();
    return saved;
  }

  function clearUndo(): void {
    undoSnapshot.value = null;
    undoLabel.value = null;
  }

  /** Ván đã chốt thì bảng điểm chuyển sang chỉ đọc (R9). */
  const isReadOnly = computed(() => game.value?.status === 'finished');

  /** Chốt ván. */
  async function finish(): Promise<Game | null> {
    const current = game.value;
    return current ? apply(finishGame(current)) : null;
  }

  /** Mở lại ván đã chốt. */
  async function reopen(): Promise<Game | null> {
    const current = game.value;
    return current ? apply(reopenGame(current)) : null;
  }

  function close(): void {
    game.value = null;
    error.value = null;
    notFound.value = false;
    clearUndo();
  }

  return {
    game,
    isLoading,
    error,
    notFound,
    standings,
    ranked,
    isReadOnly,
    undoSnapshot,
    undoLabel,
    open,
    apply,
    deleteRound,
    undoDelete,
    clearUndo,
    finish,
    reopen,
    close,
  };
});
