/**
 * Người cầm cờ: người cuối cùng bị dồn điểm khi zero-sum bật.
 *
 * Điểm của họ luôn tự tính cho tổng vòng về 0, không nhập tay và không bấm +/-.
 */
import { describe, it, expect, beforeEach } from 'vitest';
import { setActivePinia, createPinia } from 'pinia';
import GameBoardView from '../../src/views/GameBoardView.vue';
import RoundEntryView from '../../src/views/RoundEntryView.vue';
import { deleteAllGames, getGame, saveGame } from '../../src/infra/gameRepo';
import { clearDraftsForGame, loadDraft } from '../../src/infra/draftRepo';
import { setFlagHolder } from '../../src/domain/gameOps';
import { parseGame } from '../../src/domain/schema';
import { applyFlagHolder, computeStandings, flagHolderOf } from '../../src/domain/scoring';
import { buildGame, playerId } from './helpers/gameBuilder';
import { clickByText, fillByLabel, mountView, waitFor } from './helpers/mountView';

const AN = playerId('An');
const BINH = playerId('Bình');
const CHI = playerId('Chi');

function flagGame(overrides: Partial<ReturnType<typeof buildGame>> = {}) {
  return {
    ...buildGame({ players: [['An', 0], ['Bình', 0], ['Chi', 0]], zeroSum: true }),
    flagHolderId: CHI,
    ...overrides,
  };
}

beforeEach(async () => {
  setActivePinia(createPinia());
  await deleteAllGames();
  // Nháp nhập dở nằm ngoài bảng ván, và các test dùng chung mã ván `g:test`.
  await clearDraftsForGame('g:test');
});

describe('luật cầm cờ', () => {
  it('điểm người cầm cờ bù cho tổng về 0', () => {
    const result = applyFlagHolder({ [AN]: 30, [BINH]: -10, [CHI]: null }, CHI);
    expect(result[CHI]).toBe(-20);
  });

  it('ghi đè số cũ của người cầm cờ', () => {
    const result = applyFlagHolder({ [AN]: 30, [BINH]: null, [CHI]: 999 }, CHI);
    expect(result[CHI]).toBe(-30);
  });

  it('chưa ai có điểm thì ô người cầm cờ vẫn trống, vòng không bị coi là đã nhập', () => {
    const result = applyFlagHolder({ [AN]: null, [BINH]: null, [CHI]: null }, CHI);
    expect(result[CHI]).toBeNull();
  });

  it('không có người cầm cờ thì giữ nguyên các ô', () => {
    expect(applyFlagHolder({ [AN]: 5, [BINH]: undefined }, null)).toEqual({ [AN]: 5, [BINH]: null });
  });

  it('chỉ có tác dụng khi zero-sum bật', () => {
    expect(flagHolderOf(flagGame(), 0)).toBe(CHI);
    expect(flagHolderOf(flagGame({ zeroSum: false }), 0)).toBeNull();
  });

  it('người đã rời ván thì không còn là người cầm cờ ở vòng sau', () => {
    const game = buildGame({
      players: [['An', 0], ['Bình', 0], ['Chi', 0, 0, 0]],
      zeroSum: true,
      rounds: [{ An: -5, Bình: 0, Chi: 5 }],
    });
    expect(flagHolderOf({ ...game, flagHolderId: CHI }, 0)).toBe(CHI);
    expect(flagHolderOf({ ...game, flagHolderId: CHI }, 1)).toBeNull();
  });

  it('setFlagHolder chọn, bỏ, và bỏ qua mã lạ', () => {
    const game = buildGame({ players: [['An', 0], ['Bình', 0]], zeroSum: true });
    expect(setFlagHolder(game, AN).flagHolderId).toBe(AN);
    expect(setFlagHolder(setFlagHolder(game, AN), null).flagHolderId).toBeNull();
    expect(setFlagHolder(game, 'không-có')).toBe(game);
  });

  it('ván cũ không có trường này vẫn đọc được', () => {
    const game = buildGame({ players: [['An', 0], ['Bình', 0]] });
    expect(parseGame(game).flagHolderId).toBeUndefined();
    expect(parseGame({ ...game, flagHolderId: AN }).flagHolderId).toBe(AN);
  });
});

describe('màn hình nhập điểm có người cầm cờ', () => {
  async function open() {
    const game = await saveGame(flagGame());
    const view = await mountView(RoundEntryView, { route: `/game/${game.id}/round/new` });
    await waitFor(() => view.wrapper.text().includes('An'));
    return { game, ...view };
  }

  function holderRow(wrapper: Awaited<ReturnType<typeof mountView>>['wrapper']) {
    return wrapper.findAll('li').find((li) => li.text().includes('Chi'))!;
  }

  it('ô điểm bị khoá và hai nút +/- bị vô hiệu', async () => {
    const { wrapper } = await open();
    const row = holderRow(wrapper);
    expect(row.text()).toContain('Cầm cờ');
    expect(row.find('input').attributes('disabled')).toBeDefined();
    const stepButtons = row.findAll('button').filter((b) => /(Tăng|Giảm) \d+ điểm/u.test(b.attributes('aria-label') ?? ''));
    expect(stepButtons).toHaveLength(2);
    for (const button of stepButtons) expect(button.attributes('disabled')).toBeDefined();
  });

  it('người khác vẫn nhập và bấm +/- bình thường', async () => {
    const { wrapper } = await open();
    const row = wrapper.findAll('li').find((li) => li.text().includes('An'))!;
    expect(row.find('input').attributes('disabled')).toBeUndefined();
  });

  it('điểm người cầm cờ tự cập nhật, tổng luôn bằng 0 và lưu được', async () => {
    const { game, wrapper, router } = await open();
    await fillByLabel(wrapper, 'Điểm của An', '30');
    await fillByLabel(wrapper, 'Điểm của Bình', '-10');
    expect((holderRow(wrapper).find('input').element as HTMLInputElement).value).toBe('-20');
    expect(wrapper.text()).toContain('Đã cân');

    const save = wrapper.findAll('button').find((b) => b.text().includes('Lưu vòng'))!;
    expect(save.attributes('disabled')).toBeUndefined();
    await save.trigger('click');
    await waitFor(() => router.currentRoute.value.name === 'game');

    const stored = (await getGame(game.id))!;
    expect(stored.rounds[0]!.entries).toEqual({ [AN]: 30, [BINH]: -10, [CHI]: -20 });
  });

  it('người cầm cờ được 0 điểm vẫn được tính một vòng chơi', async () => {
    const { game, wrapper, router } = await open();
    await fillByLabel(wrapper, 'Điểm của An', '10');
    await fillByLabel(wrapper, 'Điểm của Bình', '-10');
    expect((holderRow(wrapper).find('input').element as HTMLInputElement).value).toBe('0');

    const save = wrapper.findAll('button').find((b) => b.text().includes('Lưu vòng'))!;
    await save.trigger('click');
    await waitFor(() => router.currentRoute.value.name === 'game');

    const stored = (await getGame(game.id))!;
    expect(stored.rounds[0]!.entries[CHI]).toBe(0);
    const chi = computeStandings(stored).find((s) => s.playerId === CHI)!;
    expect(chi.roundsPlayed).toBe(1);
  });
  it('All+/All- đổi mọi người trừ người cầm cờ, người cầm cờ đổi ngược lại cho tổng về 0', async () => {
    const { wrapper } = await open();
    const value = (name: string) =>
      (wrapper.findAll('li').find((li) => li.text().includes(name))!.find('input').element as HTMLInputElement).value;
    const allButton = (label: string) => wrapper.findAll('button').find((b) => b.text() === label)!;

    await allButton('All+1').trigger('click');
    expect(value('An')).toBe('1');
    expect(value('Bình')).toBe('1');
    expect(value('Chi')).toBe('-2');

    await allButton('All-1').trigger('click');
    await allButton('All-1').trigger('click');
    expect(value('An')).toBe('-1');
    expect(value('Bình')).toBe('-1');
    expect(value('Chi')).toBe('2');
    expect(wrapper.text()).toContain('Đã cân');

    // Nháp được ghi bất đồng bộ; chờ lần ghi cuối rồi dọn để không rò sang test sau.
    await waitFor(async () => (await loadDraft('g:test', 'new', 0))?.entries[AN] === -1);
    await clearDraftsForGame('g:test');
  });

  it('chưa nhập điểm ai thì chưa lưu được', async () => {
    const { wrapper } = await open();
    const save = wrapper.findAll('button').find((b) => b.text().includes('Lưu vòng'))!;
    expect(save.attributes('disabled')).toBeDefined();
    expect(wrapper.text()).toContain('Chưa ghi điểm cho ai');
  });

  it('bấm vào nút +/- của người cầm cờ không đổi điểm', async () => {
    const { wrapper } = await open();
    await fillByLabel(wrapper, 'Điểm của An', '10');
    const before = (holderRow(wrapper).find('input').element as HTMLInputElement).value;
    const plus = holderRow(wrapper)
      .findAll('button')
      .find((b) => (b.attributes('aria-label') ?? '').startsWith('Tăng'))!;
    await plus.trigger('click');
    expect((holderRow(wrapper).find('input').element as HTMLInputElement).value).toBe(before);
  });
});

describe('chọn người cầm cờ trên bảng điểm', () => {
  type Wrapper = Awaited<ReturnType<typeof mountView>>['wrapper'];

  async function open(game = buildGame({ players: [['An', 0], ['Bình', 0]], zeroSum: true })) {
    const saved = await saveGame(game);
    const view = await mountView(GameBoardView, { route: `/game/${saved.id}` });
    await waitFor(() => view.wrapper.text().includes('An'));
    return { game: saved, ...view };
  }

  const radio = (wrapper: Wrapper, name: string) =>
    wrapper.find<HTMLInputElement>(`input[type="radio"][aria-label="Người cầm cờ: ${name}"]`);
  const row = (wrapper: Wrapper, name: string) =>
    wrapper.findAll('li').find((li) => li.text().includes(name))!;

  it('bấm radio chỉ hỏi xác nhận, chưa đổi cờ', async () => {
    const { game, wrapper } = await open();
    await radio(wrapper, 'Bình').trigger('click');
    await waitFor(() => wrapper.text().includes('Giao cờ cho Bình'));
    expect(wrapper.find('[role="alertdialog"][aria-modal="true"]').exists()).toBe(true);
    expect(wrapper.text()).not.toContain('🚩');
    expect(radio(wrapper, 'Bình').element.checked).toBe(false);
    expect((await getGame(game.id))!.flagHolderId).toBeUndefined();
  });

  it('xác nhận thì người đó có cờ, chuyển sang người khác cũng phải xác nhận', async () => {
    const { game, wrapper } = await open();
    await radio(wrapper, 'Bình').trigger('click');
    await clickByText(wrapper, 'Xác nhận');
    await waitFor(() => row(wrapper, 'Bình').text().includes('🚩'));
    expect(radio(wrapper, 'Bình').element.checked).toBe(true);
    expect((await getGame(game.id))!.flagHolderId).toBe(BINH);

    await radio(wrapper, 'An').trigger('click');
    await waitFor(() => wrapper.text().includes('thay cho Bình'));
    expect(row(wrapper, 'Bình').text()).toContain('🚩');
    expect((await getGame(game.id))!.flagHolderId).toBe(BINH);

    await clickByText(wrapper, 'Xác nhận');
    await waitFor(() => row(wrapper, 'An').text().includes('🚩'));
    expect(row(wrapper, 'Bình').text()).not.toContain('🚩');
    expect((await getGame(game.id))!.flagHolderId).toBe(AN);
  });

  it('Esc đóng hộp thoại như bấm Huỷ', async () => {
    const { game, wrapper } = await open();
    await radio(wrapper, 'Bình').trigger('click');
    await waitFor(() => wrapper.find('[role="alertdialog"]').exists());
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    await waitFor(() => !wrapper.find('[role="alertdialog"]').exists());
    expect((await getGame(game.id))!.flagHolderId).toBeUndefined();
  });
  it('huỷ thì cờ giữ nguyên', async () => {
    const { game, wrapper } = await open({ ...buildGame({ players: [['An', 0], ['Bình', 0]], zeroSum: true }), flagHolderId: AN });
    await radio(wrapper, 'Bình').trigger('click');
    await clickByText(wrapper, 'Huỷ');
    expect(wrapper.text()).not.toContain('Giao cờ cho');
    expect(row(wrapper, 'An').text()).toContain('🚩');
    expect(radio(wrapper, 'An').element.checked).toBe(true);
    expect((await getGame(game.id))!.flagHolderId).toBe(AN);
  });

  it('bấm lại vào radio đang chọn thì hỏi rồi bỏ cờ', async () => {
    const { game, wrapper } = await open({ ...buildGame({ players: [['An', 0], ['Bình', 0]], zeroSum: true }), flagHolderId: AN });
    await radio(wrapper, 'An').trigger('click');
    await waitFor(() => wrapper.text().includes('Bỏ cờ của An'));
    expect((await getGame(game.id))!.flagHolderId).toBe(AN);
    await clickByText(wrapper, 'Xác nhận');
    await waitFor(() => !wrapper.text().includes('🚩'));
    expect((await getGame(game.id))!.flagHolderId).toBeNull();
  });

  it('không có radio khi ván không bật tổng = 0', async () => {
    const { wrapper } = await open(buildGame({ players: [['An', 0], ['Bình', 0]], zeroSum: false }));
    expect(wrapper.findAll('input[type="radio"]')).toHaveLength(0);
  });

  it('không có radio khi ván đã kết thúc', async () => {
    const { wrapper } = await open(
      buildGame({ players: [['An', 0], ['Bình', 0]], zeroSum: true, status: 'finished' }),
    );
    expect(wrapper.findAll('input[type="radio"]')).toHaveLength(0);
  });
});