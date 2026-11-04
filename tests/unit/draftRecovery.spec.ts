/**
 * Chống mất điểm đang nhập dở.
 *
 * Tình huống: trọng tài nhập được hai ô thì thoát app (có điện thoại gọi, hoặc
 * hệ điều hành thu hồi tab). Mở lại phải thấy đúng hai ô đó, không phải form trắng.
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { setActivePinia, createPinia } from 'pinia';
import RoundEntryView from '../../src/views/RoundEntryView.vue';
import { deleteAllGames, deleteGame, getGame, saveGame } from '../../src/infra/gameRepo';
import { clearDraft, countDrafts, loadDraft, saveDraft } from '../../src/infra/draftRepo';
import { db } from '../../src/infra/db';
import { clickByText, fillByLabel, mountView, waitFor } from './helpers/mountView';
import { buildGame, playerId } from './helpers/gameBuilder';

function freshGame() {
  return buildGame({ players: [['An', 0], ['Bình', 0], ['Chi', 0]], zeroSum: true });
}

function fieldValue(
  wrapper: Awaited<ReturnType<typeof mountView>>['wrapper'],
  label: string,
): string {
  return wrapper.find<HTMLInputElement>(`[aria-label="${label}"]`).element.value;
}

beforeEach(async () => {
  setActivePinia(createPinia());
  await deleteAllGames();
  await db.drafts.clear();
});

describe('lưu và đọc nháp', () => {
  it('đọc lại đúng điểm đã lưu', async () => {
    await saveDraft('g:1', 'new', { index: 0, entries: { 'p:a': -30, 'p:b': null }, note: 'ghi chú' });

    const draft = await loadDraft('g:1', 'new', 0);

    expect(draft).toEqual({ index: 0, entries: { 'p:a': -30, 'p:b': null }, note: 'ghi chú' });
  });

  it('nháp của vòng khác bị bỏ, vì điểm sẽ vào sai vòng', async () => {
    await saveDraft('g:1', 'new', { index: 2, entries: { 'p:a': -30 }, note: '' });

    // Trong lúc đó có vòng bị xoá, nên vòng mới giờ là index 1.
    expect(await loadDraft('g:1', 'new', 1)).toBeNull();
    // Và nháp lạc hậu được dọn luôn.
    expect(await countDrafts()).toBe(0);
  });

  it('nháp của vòng mới và nháp khi sửa vòng cũ không lẫn nhau', async () => {
    await saveDraft('g:1', 'new', { index: 1, entries: { 'p:a': 10 }, note: '' });
    await saveDraft('g:1', 'r:0', { index: 0, entries: { 'p:a': -10 }, note: '' });

    expect((await loadDraft('g:1', 'new', 1))!.entries['p:a']).toBe(10);
    expect((await loadDraft('g:1', 'r:0', 0))!.entries['p:a']).toBe(-10);
  });

  it('xoá ván thì dọn luôn nháp của ván đó', async () => {
    const game = await saveGame(freshGame());
    await saveDraft(game.id, 'new', { index: 0, entries: { 'p:a': 10 }, note: '' });
    await saveDraft('g:khac', 'new', { index: 0, entries: { 'p:a': 10 }, note: '' });

    await deleteGame(game.id);

    expect(await loadDraft(game.id, 'new', 0)).toBeNull();
    expect(await loadDraft('g:khac', 'new', 0)).not.toBeNull();
  });

  it('bỏ nháp được', async () => {
    await saveDraft('g:1', 'new', { index: 0, entries: { 'p:a': 10 }, note: '' });

    await clearDraft('g:1', 'new');

    expect(await loadDraft('g:1', 'new', 0)).toBeNull();
  });
});

describe('màn hình nhập điểm', () => {
  it('tự lưu điểm vừa nhập mà không cần bấm gì', async () => {
    const game = await saveGame(freshGame());
    const { wrapper } = await mountView(RoundEntryView, { route: `/game/${game.id}/round/new` });
    await waitFor(() => wrapper.find('[aria-label="Điểm của An"]').exists());

    await fillByLabel(wrapper, 'Điểm của An', '-30');
    await fillByLabel(wrapper, 'Điểm của Bình', '10');

    await waitFor(async () => (await countDrafts()) > 0, { label: 'nháp được ghi xuống' });
    const draft = await loadDraft(game.id, 'new', 0);
    expect(draft!.entries[playerId('An')]).toBe(-30);
    expect(draft!.entries[playerId('Bình')]).toBe(10);
  });

  it('mở lại thì khôi phục điểm dở và nói rõ là đã khôi phục', async () => {
    const game = await saveGame(freshGame());
    await saveDraft(game.id, 'new', {
      index: 0,
      entries: { [playerId('An')]: -30, [playerId('Bình')]: 10, [playerId('Chi')]: null },
      note: 'dở dang',
    });

    const { wrapper } = await mountView(RoundEntryView, { route: `/game/${game.id}/round/new` });
    await waitFor(() => wrapper.text().includes('Đã khôi phục'));

    expect(fieldValue(wrapper, 'Điểm của An')).toBe('-30');
    expect(fieldValue(wrapper, 'Điểm của Bình')).toBe('10');
    expect(fieldValue(wrapper, 'Điểm của Chi')).toBe('');
  });

  it('nháp rỗng thì không báo gì — không có gì để khôi phục', async () => {
    const game = await saveGame(freshGame());
    await saveDraft(game.id, 'new', {
      index: 0,
      entries: { [playerId('An')]: null, [playerId('Bình')]: null },
      note: '',
    });

    const { wrapper } = await mountView(RoundEntryView, { route: `/game/${game.id}/round/new` });
    await waitFor(() => wrapper.find('[aria-label="Điểm của An"]').exists());

    expect(wrapper.text()).not.toContain('Đã khôi phục');
  });

  it('bấm "Nhập lại" thì xoá hết và bỏ nháp', async () => {
    const game = await saveGame(freshGame());
    await saveDraft(game.id, 'new', {
      index: 0,
      entries: { [playerId('An')]: -30, [playerId('Bình')]: 10 },
      note: '',
    });
    const { wrapper } = await mountView(RoundEntryView, { route: `/game/${game.id}/round/new` });
    await waitFor(() => wrapper.text().includes('Đã khôi phục'));

    await clickByText(wrapper, 'Nhập lại');
    await waitFor(() => fieldValue(wrapper, 'Điểm của An') === '', {
      label: 'các ô được xoá sau khi bỏ nháp',
    });

    expect(await loadDraft(game.id, 'new', 0)).toBeNull();
  });

  it('lưu vòng xong thì nháp hết việc, không hiện lại ở vòng sau', async () => {
    const game = await saveGame(freshGame());
    const { wrapper, router } = await mountView(RoundEntryView, {
      route: `/game/${game.id}/round/new`,
    });
    await waitFor(() => wrapper.find('[aria-label="Điểm của An"]').exists());

    await fillByLabel(wrapper, 'Điểm của An', '-30');
    await fillByLabel(wrapper, 'Điểm của Bình', '30');
    await clickByText(wrapper, 'Lưu vòng');
    await waitFor(() => router.currentRoute.value.name === 'game');

    expect((await getGame(game.id))!.rounds).toHaveLength(1);
    expect(await loadDraft(game.id, 'new', 1)).toBeNull();
  });
});
