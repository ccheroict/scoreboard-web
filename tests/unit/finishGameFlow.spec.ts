/**
 * Kết thúc ván, mở lại, và lịch sử.
 *
 * "Kết thúc" phải thực sự chặn việc nhập/sửa — kể cả khi mở thẳng đường dẫn
 * nhập điểm — nhưng không được là cánh cửa một chiều.
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { setActivePinia, createPinia } from 'pinia';
import GameBoardView from '../../src/views/GameBoardView.vue';
import HistoryView from '../../src/views/HistoryView.vue';
import HomeView from '../../src/views/HomeView.vue';
import RoundEntryView from '../../src/views/RoundEntryView.vue';
import { deleteAllGames, getGame, saveGame } from '../../src/infra/gameRepo';
import { useAuthStore } from '../../src/stores/authStore';
import { clickByText, mountView, waitFor } from './helpers/mountView';
import { buildGame } from './helpers/gameBuilder';

function playedGame(overrides: { id?: string; name?: string; status?: 'active' | 'finished' } = {}) {
  const game = buildGame({
    id: overrides.id,
    players: [['An', 0], ['Bình', 0]],
    rounds: [{ An: -10, Bình: 10 }, { An: -20, Bình: 20 }],
    status: overrides.status ?? 'active',
  });
  return { ...game, name: overrides.name ?? game.name };
}

beforeEach(async () => {
  setActivePinia(createPinia());
  await deleteAllGames();
  useAuthStore().continueAsGuest();
});

describe('kết thúc ván', () => {
  it('phải xác nhận, và câu hỏi nói rõ là mở lại được', async () => {
    const game = await saveGame(playedGame());
    const { wrapper } = await mountView(GameBoardView, { route: `/game/${game.id}` });
    await waitFor(() => wrapper.text().includes('Kết thúc ván'));

    await clickByText(wrapper, 'Kết thúc ván');

    const dialog = wrapper.find('[role="alertdialog"][aria-modal="true"]');
    expect(dialog.exists()).toBe(true);
    expect(dialog.text()).toContain('Mở lại được bất cứ lúc nào');
    expect((await getGame(game.id))!.status).toBe('active');
  });

  it('huỷ hộp thoại thì ván vẫn đang chơi', async () => {
    const game = await saveGame(playedGame());
    const { wrapper } = await mountView(GameBoardView, { route: `/game/${game.id}` });
    await waitFor(() => wrapper.text().includes('Kết thúc ván'));
    await clickByText(wrapper, 'Kết thúc ván');
    await clickByText(wrapper.find('[role="alertdialog"]'), 'Huỷ');
    expect(wrapper.find('[role="alertdialog"]').exists()).toBe(false);
    expect((await getGame(game.id))!.status).toBe('active');
  });

  it('sau khi chốt: bảng điểm chỉ đọc, không còn nút nhập vòng', async () => {
    const game = await saveGame(playedGame());
    const { wrapper } = await mountView(GameBoardView, { route: `/game/${game.id}` });
    await waitFor(() => wrapper.text().includes('Kết thúc ván'));

    await clickByText(wrapper, 'Kết thúc ván');
    await clickByText(wrapper.find('[role="alertdialog"]'), 'Kết thúc ván');
    await waitFor(() => wrapper.text().includes('Ván đã kết thúc'));

    expect((await getGame(game.id))!.status).toBe('finished');
    expect(wrapper.text()).not.toContain('Vòng mới');
    expect(wrapper.text()).not.toContain('Bấm vào một vòng để sửa');
    // Điểm vẫn hiện đầy đủ.
    expect(wrapper.text()).toContain('-30');
    expect(wrapper.text()).toContain('+30');
  });

  it('mở lại được, và nút nhập vòng trở lại', async () => {
    const game = await saveGame(playedGame({ status: 'finished' }));
    const { wrapper } = await mountView(GameBoardView, { route: `/game/${game.id}` });
    await waitFor(() => wrapper.text().includes('Mở lại ván'));

    await clickByText(wrapper, 'Mở lại ván');
    await waitFor(() => wrapper.text().includes('Vòng mới'));

    expect((await getGame(game.id))!.status).toBe('active');
  });
});

describe('ván đã chốt thì không nhập hay sửa điểm được', () => {
  it('mở thẳng đường dẫn nhập vòng mới: bị chặn kèm lời giải thích', async () => {
    const game = await saveGame(playedGame({ status: 'finished' }));

    const { wrapper } = await mountView(RoundEntryView, {
      route: `/game/${game.id}/round/new`,
    });
    await waitFor(() => wrapper.text().includes('đã kết thúc'));

    expect(wrapper.text()).toContain('Hãy mở lại ván');
    expect(wrapper.findAll('button').some((b) => b.text().includes('Lưu vòng'))).toBe(false);
  });

  it('mở thẳng đường dẫn sửa vòng cũ: cũng bị chặn', async () => {
    const game = await saveGame(playedGame({ status: 'finished' }));

    const { wrapper } = await mountView(RoundEntryView, {
      route: `/game/${game.id}/round/${game.rounds[0]!.id}`,
    });
    await waitFor(() => wrapper.text().includes('đã kết thúc'));

    expect(wrapper.findAll('button').some((b) => b.text().includes('Xoá vòng'))).toBe(false);
  });
});

describe('lịch sử ván đã xong', () => {
  it('trang chủ chỉ hiện vài ván gần nhất, kèm đường tới danh sách đầy đủ', async () => {
    for (let index = 0; index < 5; index += 1) {
      await saveGame({
        ...playedGame({ id: `g:${index}`, name: `Ván ${index}`, status: 'finished' }),
        updatedAt: 1_700_000_000_000 + index,
      });
    }

    const { wrapper } = await mountView(HomeView, { route: '/' });
    await waitFor(() => wrapper.text().includes('Đã xong'));

    expect(wrapper.text()).toContain('Xem tất cả 5 ván đã xong');
    // Ba ván mới nhất (4, 3, 2) hiện ra; ván cũ nhất thì không.
    expect(wrapper.text()).toContain('Ván 4');
    expect(wrapper.text()).not.toContain('Ván 0');
  });

  it('trang lịch sử hiện hết ván đã xong', async () => {
    for (let index = 0; index < 5; index += 1) {
      await saveGame(playedGame({ id: `g:${index}`, name: `Ván ${index}`, status: 'finished' }));
    }

    const { wrapper } = await mountView(HistoryView, { route: '/history' });
    await waitFor(() => wrapper.text().includes('Ván 0'));

    for (let index = 0; index < 5; index += 1) {
      expect(wrapper.text()).toContain(`Ván ${index}`);
    }
  });

  it('chưa có ván nào xong thì nói rõ cách chốt ván', async () => {
    await saveGame(playedGame());

    const { wrapper } = await mountView(HistoryView, { route: '/history' });
    await waitFor(() => wrapper.text().includes('Chưa có ván nào kết thúc'));

    expect(wrapper.text()).toContain('Kết thúc ván');
  });
});
