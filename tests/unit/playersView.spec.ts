/**
 * Thêm người giữa ván và cho rời ván.
 *
 * Điều dễ sai nhất: người mới không được làm hỏng các vòng cũ, và người rời ván
 * không được mất điểm đã có.
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { setActivePinia, createPinia } from 'pinia';
import PlayersView from '../../src/views/PlayersView.vue';
import RoundEntryView from '../../src/views/RoundEntryView.vue';
import { deleteAllGames, getGame, saveGame } from '../../src/infra/gameRepo';
import { computeStandings, isRoundValid, participantsOf } from '../../src/domain/scoring';
import { clickByText, fillByLabel, mountView, waitFor } from './helpers/mountView';
import { buildGame, standingNamed } from './helpers/gameBuilder';

function gameWithThreeRounds() {
  return buildGame({
    players: [['An', 0], ['Bình', 0]],
    zeroSum: true,
    rounds: [
      { An: -10, Bình: 10 },
      { An: -20, Bình: 20 },
      { An: -30, Bình: 30 },
    ],
  });
}

beforeEach(async () => {
  setActivePinia(createPinia());
  await deleteAllGames();
});

/**
 * Cho người chơi đầu danh sách rời ván, qua đủ hai bước xác nhận.
 *
 * Phải khoanh vùng trong đúng thẻ `<li>` của người đó: nhãn nút và nút khẳng
 * định cùng mang chữ "Cho rời ván", nên tìm theo chữ trên cả trang sẽ bấm vào
 * nút của người khác.
 */
async function leaveFirstPlayer(wrapper: Awaited<ReturnType<typeof mountView>>['wrapper']) {
  const row = wrapper.findAll('li')[0]!;
  await clickByText(row, 'Cho rời ván');
  await clickByText(wrapper.findAll('li')[0]!, 'Cho rời ván');
  await waitFor(() => wrapper.text().includes('đã rời'));
}

describe('thêm người chơi giữa ván', () => {
  it('nói rõ người mới sẽ vào từ vòng nào', async () => {
    const game = await saveGame(gameWithThreeRounds());
    const { wrapper } = await mountView(PlayersView, { route: `/game/${game.id}/players` });
    await waitFor(() => wrapper.text().includes('Thêm người chơi'));

    expect(wrapper.text()).toContain('tham gia từ vòng 4');
  });

  it('người mới có điểm khởi đầu riêng và chưa chơi vòng nào', async () => {
    const game = await saveGame(gameWithThreeRounds());
    const { wrapper } = await mountView(PlayersView, { route: `/game/${game.id}/players` });
    await waitFor(() => wrapper.text().includes('Thêm người chơi'));

    await fillByLabel(wrapper, 'Tên người chơi mới', 'Chi');
    await fillByLabel(wrapper, 'Điểm khởi đầu của người chơi mới', '200');
    await clickByText(wrapper, 'Thêm vào ván');
    await waitFor(() => wrapper.text().includes('Chi'));

    const stored = (await getGame(game.id))!;
    const chi = stored.players.find((p) => p.name === 'Chi')!;
    expect(chi.joinedAtRound).toBe(3);
    expect(chi.initialScore).toBe(200);
    expect(standingNamed(computeStandings(stored), 'Chi')).toMatchObject({
      total: 200,
      roundsPlayed: 0,
    });
  });

  it('các vòng cũ vẫn hợp lệ và không có ô nào của người mới', async () => {
    const game = await saveGame(gameWithThreeRounds());
    const { wrapper } = await mountView(PlayersView, { route: `/game/${game.id}/players` });
    await waitFor(() => wrapper.text().includes('Thêm người chơi'));

    await fillByLabel(wrapper, 'Tên người chơi mới', 'Chi');
    await clickByText(wrapper, 'Thêm vào ván');
    await waitFor(() => wrapper.text().includes('vào từ vòng 4'));

    const stored = (await getGame(game.id))!;
    for (const round of stored.rounds) {
      expect(Object.keys(round.entries)).toHaveLength(2);
      expect(isRoundValid(stored, { index: round.index, entries: round.entries, note: '' })).toBe(
        true,
      );
    }
  });

  it('trùng tên: chặn và không thêm ai', async () => {
    const game = await saveGame(gameWithThreeRounds());
    const { wrapper } = await mountView(PlayersView, { route: `/game/${game.id}/players` });
    await waitFor(() => wrapper.text().includes('Thêm người chơi'));

    await fillByLabel(wrapper, 'Tên người chơi mới', 'an');
    await clickByText(wrapper, 'Thêm vào ván');

    expect(wrapper.text()).toContain('Đã có người tên');
    expect((await getGame(game.id))!.players).toHaveLength(2);
  });

  it('tên trống: chặn', async () => {
    const game = await saveGame(gameWithThreeRounds());
    const { wrapper } = await mountView(PlayersView, { route: `/game/${game.id}/players` });
    await waitFor(() => wrapper.text().includes('Thêm người chơi'));

    await clickByText(wrapper, 'Thêm vào ván');

    expect(wrapper.text()).toContain('Hãy nhập tên người chơi');
  });
});

describe('vòng tiếp theo sau khi thêm người', () => {
  it('người mới xuất hiện trong màn hình nhập điểm và zero-sum tính trên cả 3 người', async () => {
    const game = await saveGame(gameWithThreeRounds());
    const players = await mountView(PlayersView, { route: `/game/${game.id}/players` });
    await waitFor(() => players.wrapper.text().includes('Thêm người chơi'));

    await fillByLabel(players.wrapper, 'Tên người chơi mới', 'Chi');
    await clickByText(players.wrapper, 'Thêm vào ván');
    await waitFor(() => players.wrapper.text().includes('vào từ vòng 4'));

    const entry = await mountView(RoundEntryView, {
      route: `/game/${game.id}/round/new`,
      pinia: players.pinia,
    });
    await waitFor(() => entry.wrapper.find('[aria-label="Điểm của Chi"]').exists());

    await fillByLabel(entry.wrapper, 'Điểm của An', '-30');
    await fillByLabel(entry.wrapper, 'Điểm của Bình', '10');
    expect(entry.wrapper.text()).toContain('Còn thiếu');

    await fillByLabel(entry.wrapper, 'Điểm của Chi', '20');
    expect(entry.wrapper.text()).toContain('Đã cân');

    await clickByText(entry.wrapper, 'Lưu vòng');
    await waitFor(() => entry.router.currentRoute.value.name === 'game');

    const stored = (await getGame(game.id))!;
    expect(stored.rounds).toHaveLength(4);
    expect(Object.keys(stored.rounds[3]!.entries)).toHaveLength(3);
  });
});

describe('cho rời ván', () => {
  it('phải xác nhận, và câu hỏi nói rõ điểm vẫn được giữ', async () => {
    const game = await saveGame(gameWithThreeRounds());
    const { wrapper } = await mountView(PlayersView, { route: `/game/${game.id}/players` });
    await waitFor(() => wrapper.text().includes('Thêm người chơi'));

    await clickByText(wrapper, 'Cho rời ván');

    expect(wrapper.text()).toContain('Điểm đã có vẫn giữ nguyên');
  });

  it('người rời ván không còn ở vòng kế tiếp nhưng giữ nguyên tổng điểm', async () => {
    const game = await saveGame(gameWithThreeRounds());
    const { wrapper } = await mountView(PlayersView, { route: `/game/${game.id}/players` });
    await waitFor(() => wrapper.text().includes('Thêm người chơi'));

    await leaveFirstPlayer(wrapper);

    const stored = (await getGame(game.id))!;
    const an = stored.players.find((p) => p.name === 'An')!;
    expect(an.leftAfterRound).toBe(2);
    expect(participantsOf(stored, 3).map((p) => p.name)).toEqual(['Bình']);
    expect(standingNamed(computeStandings(stored), 'An').total).toBe(-60);
  });

  it('cho chơi lại được, dành cho trường hợp bấm nhầm', async () => {
    const game = await saveGame(gameWithThreeRounds());
    const { wrapper } = await mountView(PlayersView, { route: `/game/${game.id}/players` });
    await waitFor(() => wrapper.text().includes('Thêm người chơi'));

    await leaveFirstPlayer(wrapper);

    await clickByText(wrapper, 'Cho chơi lại');
    await waitFor(() => !wrapper.text().includes('Cho chơi lại'));

    expect((await getGame(game.id))!.players.find((p) => p.name === 'An')!.leftAfterRound).toBeNull();
  });
});
