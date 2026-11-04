/**
 * Sửa và xoá vòng đã lưu.
 *
 * Điều phải đúng tuyệt đối: sau mỗi lần sửa hay xoá, tổng điểm khớp với những
 * con số còn lại trong bảng. Đó là lý do tổng không bao giờ được lưu sẵn.
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { setActivePinia, createPinia } from 'pinia';
import GameBoardView from '../../src/views/GameBoardView.vue';
import RoundEntryView from '../../src/views/RoundEntryView.vue';
import { deleteAllGames, getGame, saveGame } from '../../src/infra/gameRepo';
import { computeStandings } from '../../src/domain/scoring';
import { clickByText, fillByLabel, mountView, waitFor } from './helpers/mountView';
import { buildGame, playerId, standingOf } from './helpers/gameBuilder';

function threeRoundGame() {
  return buildGame({
    players: [['An', 0], ['Bình', 0]],
    zeroSum: true,
    rounds: [
      { An: -10, Bình: 10 },
      { An: -30, Bình: 30 },
      { An: -20, Bình: 20 },
    ],
  });
}

beforeEach(async () => {
  setActivePinia(createPinia());
  await deleteAllGames();
});

describe('mở vòng cũ ra sửa', () => {
  it('ô điểm hiện đúng số đã lưu', async () => {
    const game = await saveGame(threeRoundGame());
    const roundId = game.rounds[1]!.id;

    const { wrapper } = await mountView(RoundEntryView, {
      route: `/game/${game.id}/round/${roundId}`,
    });
    await waitFor(() => wrapper.text().includes('An'));

    expect(wrapper.find<HTMLInputElement>('[aria-label="Điểm của An"]').element.value).toBe('-30');
    expect(wrapper.find<HTMLInputElement>('[aria-label="Điểm của Bình"]').element.value).toBe('30');
    expect(wrapper.text()).toContain('Vòng 2');
  });

  it('sửa điểm rồi lưu: tổng được tính lại, số vòng không đổi', async () => {
    const game = await saveGame(threeRoundGame());
    const roundId = game.rounds[1]!.id;
    const { wrapper, router } = await mountView(RoundEntryView, {
      route: `/game/${game.id}/round/${roundId}`,
    });
    await waitFor(() => wrapper.text().includes('An'));

    await fillByLabel(wrapper, 'Điểm của An', '-50');
    await fillByLabel(wrapper, 'Điểm của Bình', '50');
    await clickByText(wrapper, 'Lưu vòng');
    await waitFor(() => router.currentRoute.value.name === 'game');

    const stored = (await getGame(game.id))!;
    expect(stored.rounds).toHaveLength(3);
    expect(stored.rounds[1]!.id).toBe(roundId);
    // An: -10 -50 -20 = -80
    expect(standingOf(computeStandings(stored), 'An').total).toBe(-80);
    expect(standingOf(computeStandings(stored), 'Bình').total).toBe(80);
  });

  it('sửa thành vòng lệch: bị chặn đúng như lúc nhập mới', async () => {
    const game = await saveGame(threeRoundGame());
    const { wrapper } = await mountView(RoundEntryView, {
      route: `/game/${game.id}/round/${game.rounds[1]!.id}`,
    });
    await waitFor(() => wrapper.text().includes('An'));

    await fillByLabel(wrapper, 'Điểm của An', '-50');

    const save = wrapper.findAll('button').find((b) => b.text().includes('Lưu vòng'))!;
    expect(save.attributes('disabled')).toBeDefined();
    expect(wrapper.text()).toContain('Còn thiếu');
  });

  it('mã vòng không tồn tại: nói rõ thay vì hiện form rỗng', async () => {
    const game = await saveGame(threeRoundGame());
    const { wrapper } = await mountView(RoundEntryView, {
      route: `/game/${game.id}/round/vòng-không-có`,
    });
    await waitFor(() => wrapper.text().includes('Không tìm thấy vòng'));

    expect(wrapper.text()).toContain('Không tìm thấy vòng này');
  });
});

describe('xoá vòng', () => {
  it('phải xác nhận, và câu hỏi nói rõ hậu quả', async () => {
    const game = await saveGame(threeRoundGame());
    const { wrapper } = await mountView(RoundEntryView, {
      route: `/game/${game.id}/round/${game.rounds[1]!.id}`,
    });
    await waitFor(() => wrapper.text().includes('An'));

    await clickByText(wrapper, 'Xoá vòng này');

    expect(wrapper.text()).toContain('bị trừ khỏi tổng');
    // Chưa xoá gì khi chưa khẳng định.
    expect((await getGame(game.id))!.rounds).toHaveLength(3);
  });

  it('huỷ xác nhận thì không xoá', async () => {
    const game = await saveGame(threeRoundGame());
    const { wrapper } = await mountView(RoundEntryView, {
      route: `/game/${game.id}/round/${game.rounds[1]!.id}`,
    });
    await waitFor(() => wrapper.text().includes('An'));

    await clickByText(wrapper, 'Xoá vòng này');
    await clickByText(wrapper, 'Huỷ');

    expect((await getGame(game.id))!.rounds).toHaveLength(3);
  });

  it('xoá vòng giữa: các vòng sau được đánh lại số và tổng khớp', async () => {
    const game = await saveGame(threeRoundGame());
    const { wrapper, router } = await mountView(RoundEntryView, {
      route: `/game/${game.id}/round/${game.rounds[1]!.id}`,
    });
    await waitFor(() => wrapper.text().includes('An'));

    await clickByText(wrapper, 'Xoá vòng này');
    await clickByText(wrapper, 'Xoá vòng');
    await waitFor(() => router.currentRoute.value.name === 'game');

    const stored = (await getGame(game.id))!;
    expect(stored.rounds.map((r) => r.index)).toEqual([0, 1]);
    expect(stored.rounds.map((r) => r.entries[playerId('An')])).toEqual([-10, -20]);
    expect(standingOf(computeStandings(stored), 'An').total).toBe(-30);
  });
});

describe('hoàn tác sau khi xoá', () => {
  it('dải hoàn tác hiện ra và khôi phục đúng vòng vừa xoá', async () => {
    const game = await saveGame(threeRoundGame());

    // Xoá vòng 2 từ màn hình sửa.
    const entry = await mountView(RoundEntryView, {
      route: `/game/${game.id}/round/${game.rounds[1]!.id}`,
    });
    await waitFor(() => entry.wrapper.text().includes('An'));
    await clickByText(entry.wrapper, 'Xoá vòng này');
    await clickByText(entry.wrapper, 'Xoá vòng');
    await waitFor(() => entry.router.currentRoute.value.name === 'game');

    expect((await getGame(game.id))!.rounds).toHaveLength(2);

    // Bảng điểm dùng chung store nên thấy được dải hoàn tác.
    const board = await mountView(GameBoardView, {
      route: `/game/${game.id}`,
      pinia: entry.pinia,
    });
    await waitFor(() => board.wrapper.text().includes('Đã xoá vòng 2'));

    await clickByText(board.wrapper, 'Hoàn tác');
    await waitFor(() => !board.wrapper.text().includes('Đã xoá vòng 2'));

    const stored = (await getGame(game.id))!;
    expect(stored.rounds).toHaveLength(3);
    expect(stored.rounds.map((r) => r.entries[playerId('An')])).toEqual([-10, -30, -20]);
    expect(standingOf(computeStandings(stored), 'An').total).toBe(-60);
  });
});

describe('bấm vào hàng trong bảng để sửa', () => {
  it('chuyển sang màn hình sửa đúng vòng đó', async () => {
    const game = await saveGame(threeRoundGame());
    const { wrapper, router } = await mountView(GameBoardView, { route: `/game/${game.id}` });
    await waitFor(() => wrapper.text().includes('Chi tiết từng vòng'));

    const rows = wrapper.findAll('tbody tr');
    await rows[1]!.trigger('click');
    await waitFor(() => router.currentRoute.value.name === 'round-edit');

    expect(router.currentRoute.value.params.roundId).toBe(game.rounds[1]!.id);
  });
});
