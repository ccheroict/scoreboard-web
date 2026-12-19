/**
 * Màn hình nhập điểm.
 *
 * Yêu cầu quan trọng nhất của app nằm ở đây: khi ván bật zero-sum thì **không
 * thể** lưu một vòng lệch, và người dùng phải thấy ngay còn thiếu bao nhiêu.
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { setActivePinia, createPinia } from 'pinia';
import RoundEntryView from '../../src/views/RoundEntryView.vue';
import { deleteAllGames, getGame, saveGame } from '../../src/infra/gameRepo';
import { loadDraft } from '../../src/infra/draftRepo';
import { createGame } from '../../src/domain/gameOps';
import type { Game } from '../../src/domain/types';
import { clickByText, fillByLabel, mountView, waitFor } from './helpers/mountView';

async function seedGame(options: { zeroSum?: boolean; rounds?: Game['rounds'] } = {}) {
  const game = createGame(
    {
      name: 'Tiến lên',
      ownerKey: 'guest',
      zeroSum: options.zeroSum ?? true,
      players: [
        { name: 'An', initialScore: 0 },
        { name: 'Bình', initialScore: 0 },
        { name: 'Chi', initialScore: 0 },
      ],
    },
    1_700_000_000_000,
  );
  return saveGame({ ...game, rounds: options.rounds ?? [] });
}

function saveButton(wrapper: Awaited<ReturnType<typeof mountView>>['wrapper']) {
  const button = wrapper
    .findAll('button')
    .find((el) => el.text().includes('Lưu vòng') || el.text().includes('Đang lưu'));
  if (!button) throw new Error('Không tìm thấy nút Lưu vòng');
  return button;
}

beforeEach(async () => {
  setActivePinia(createPinia());
  await deleteAllGames();
});

describe('zero-sum bật', () => {
  it('vòng chưa cân: nút lưu bị vô hiệu và hiện số còn thiếu', async () => {
    const game = await seedGame({ zeroSum: true });
    const { wrapper } = await mountView(RoundEntryView, { route: `/game/${game.id}/round/new` });
    await waitFor(() => wrapper.text().includes('An'));

    await fillByLabel(wrapper, 'Điểm của An', '-30');
    await fillByLabel(wrapper, 'Điểm của Bình', '10');
    await fillByLabel(wrapper, 'Điểm của Chi', '10');

    expect(wrapper.text()).toContain('Còn thiếu');
    expect(wrapper.text()).toContain('+10');
    expect(saveButton(wrapper).attributes('disabled')).toBeDefined();
  });

  it('vòng cân: lưu được và quay về bảng điểm', async () => {
    const game = await seedGame({ zeroSum: true });
    const { wrapper, router } = await mountView(RoundEntryView, {
      route: `/game/${game.id}/round/new`,
    });
    await waitFor(() => wrapper.text().includes('An'));

    await fillByLabel(wrapper, 'Điểm của An', '-30');
    await fillByLabel(wrapper, 'Điểm của Bình', '10');
    await fillByLabel(wrapper, 'Điểm của Chi', '20');

    expect(wrapper.text()).toContain('Đã cân');
    expect(saveButton(wrapper).attributes('disabled')).toBeUndefined();

    await saveButton(wrapper).trigger('click');
    await waitFor(() => router.currentRoute.value.name === 'game');

    const stored = await getGame(game.id);
    expect(stored!.rounds).toHaveLength(1);
    expect([...Object.values(stored!.rounds[0]!.entries)].sort((a, b) => a - b)).toEqual([
      -30, 10, 20,
    ]);
  });

  it('sửa số cho cân rồi lưu được — đúng tình huống nhập sai một số', async () => {
    const game = await seedGame({ zeroSum: true });
    const { wrapper } = await mountView(RoundEntryView, { route: `/game/${game.id}/round/new` });
    await waitFor(() => wrapper.text().includes('An'));

    await fillByLabel(wrapper, 'Điểm của An', '-30');
    await fillByLabel(wrapper, 'Điểm của Bình', '10');
    await fillByLabel(wrapper, 'Điểm của Chi', '10');
    expect(saveButton(wrapper).attributes('disabled')).toBeDefined();

    await fillByLabel(wrapper, 'Điểm của Chi', '20');

    expect(saveButton(wrapper).attributes('disabled')).toBeUndefined();
  });

  it('vòng rỗng: không lưu được', async () => {
    const game = await seedGame({ zeroSum: true });
    const { wrapper } = await mountView(RoundEntryView, { route: `/game/${game.id}/round/new` });
    await waitFor(() => wrapper.text().includes('An'));

    expect(wrapper.text()).toContain('Chưa ghi điểm cho ai');
    expect(saveButton(wrapper).attributes('disabled')).toBeDefined();
  });

  it('nút dồn phần còn lại làm vòng cân ngay', async () => {
    const game = await seedGame({ zeroSum: true });
    const { wrapper } = await mountView(RoundEntryView, { route: `/game/${game.id}/round/new` });
    await waitFor(() => wrapper.text().includes('An'));

    await fillByLabel(wrapper, 'Điểm của An', '10');
    await fillByLabel(wrapper, 'Điểm của Bình', '10');

    // Chi là người cuối chưa nhập, nên được đề nghị nhận phần còn lại.
    expect(wrapper.text()).toContain('Dồn -20 cho Chi');

    await clickByText(wrapper, 'Dồn -20 cho Chi');

    expect(wrapper.text()).toContain('Đã cân');
    expect(saveButton(wrapper).attributes('disabled')).toBeUndefined();
  });
});

describe('zero-sum tắt', () => {
  it('tổng khác 0 vẫn lưu được, và không hiện "còn thiếu"', async () => {
    const game = await seedGame({ zeroSum: false });
    const { wrapper, router } = await mountView(RoundEntryView, {
      route: `/game/${game.id}/round/new`,
    });
    await waitFor(() => wrapper.text().includes('An'));

    await fillByLabel(wrapper, 'Điểm của An', '-30');
    await fillByLabel(wrapper, 'Điểm của Bình', '10');

    expect(wrapper.text()).not.toContain('Còn thiếu');
    expect(saveButton(wrapper).attributes('disabled')).toBeUndefined();

    await saveButton(wrapper).trigger('click');
    await waitFor(() => router.currentRoute.value.name === 'game');

    expect((await getGame(game.id))!.rounds).toHaveLength(1);
  });
});

describe('ô nhập điểm', () => {
  it('không có nút đổi dấu; điểm âm nhập bằng nút trừ', async () => {
    const game = await seedGame({ zeroSum: false });
    const { wrapper } = await mountView(RoundEntryView, { route: `/game/${game.id}/round/new` });
    await waitFor(() => wrapper.text().includes('An'));

    expect(wrapper.find('[aria-label="Đổi dấu điểm"]').exists()).toBe(false);

    await wrapper.find('[aria-label^="Giảm"][aria-label$="cho An"]').trigger('click');

    expect(Number(wrapper.find<HTMLInputElement>('[aria-label="Điểm của An"]').element.value)).toBeLessThan(0);
  });

  it('bỏ ký tự không phải số, không để giá trị vô nghĩa lọt vào', async () => {
    const game = await seedGame({ zeroSum: false });
    const { wrapper } = await mountView(RoundEntryView, { route: `/game/${game.id}/round/new` });
    await waitFor(() => wrapper.text().includes('An'));

    await fillByLabel(wrapper, 'Điểm của An', '1a2.5b');

    expect(wrapper.find<HTMLInputElement>('[aria-label="Điểm của An"]').element.value).toBe('125');
  });

  it('ô trống nghĩa là không tham gia, không được lưu thành 0 điểm', async () => {
    const game = await seedGame({ zeroSum: true });
    const { wrapper, router } = await mountView(RoundEntryView, {
      route: `/game/${game.id}/round/new`,
    });
    await waitFor(() => wrapper.text().includes('An'));

    await fillByLabel(wrapper, 'Điểm của An', '-25');
    await fillByLabel(wrapper, 'Điểm của Bình', '25');
    // Ô của Chi để trống.

    await saveButton(wrapper).trigger('click');
    await waitFor(() => router.currentRoute.value.name === 'game');

    const round = (await getGame(game.id))!.rounds[0]!;
    expect(Object.keys(round.entries)).toHaveLength(2);
  });
});

describe('ghi chú vòng', () => {
  it('ghi chú được lưu cùng vòng', async () => {
    const game = await seedGame({ zeroSum: false });
    const { wrapper, router } = await mountView(RoundEntryView, {
      route: `/game/${game.id}/round/new`,
    });
    await waitFor(() => wrapper.text().includes('An'));

    await fillByLabel(wrapper, 'Điểm của An', '10');
    const note = wrapper.find('input[placeholder="Ví dụ: tới trắng"]');
    await note.setValue('tới trắng');

    await saveButton(wrapper).trigger('click');
    await waitFor(() => router.currentRoute.value.name === 'game');

    expect((await getGame(game.id))!.rounds[0]!.note).toBe('tới trắng');
  });
});

describe('nút tăng/giảm điểm', () => {
  function fieldValue(
    wrapper: Awaited<ReturnType<typeof mountView>>['wrapper'],
    name: string,
  ): string {
    return wrapper.find<HTMLInputElement>(`[aria-label="Điểm của ${name}"]`).element.value;
  }

  async function press(
    wrapper: Awaited<ReturnType<typeof mountView>>['wrapper'],
    label: string,
  ): Promise<void> {
    const button = wrapper.find(`[aria-label="${label}"]`);
    if (!button.exists()) throw new Error(`Không tìm thấy nút "${label}"`);
    await button.trigger('click');
  }

  it('ô trống: bấm + là có điểm ngay, không cần mở bàn phím', async () => {
    const game = await seedGame({ zeroSum: false });
    const { wrapper } = await mountView(RoundEntryView, { route: `/game/${game.id}/round/new` });
    await waitFor(() => wrapper.find('[aria-label="Điểm của An"]').exists());

    await press(wrapper, 'Tăng 1 điểm cho An');

    expect(fieldValue(wrapper, 'An')).toBe('1');
  });

  it('ô trống: bấm − ra điểm âm', async () => {
    const game = await seedGame({ zeroSum: false });
    const { wrapper } = await mountView(RoundEntryView, { route: `/game/${game.id}/round/new` });
    await waitFor(() => wrapper.find('[aria-label="Điểm của An"]').exists());

    await press(wrapper, 'Giảm 1 điểm cho An');

    expect(fieldValue(wrapper, 'An')).toBe('-1');
  });

  it('cộng dồn vào số đã gõ bằng bàn phím', async () => {
    const game = await seedGame({ zeroSum: false });
    const { wrapper } = await mountView(RoundEntryView, { route: `/game/${game.id}/round/new` });
    await waitFor(() => wrapper.find('[aria-label="Điểm của An"]').exists());

    await fillByLabel(wrapper, 'Điểm của An', '30');
    await press(wrapper, 'Tăng 1 điểm cho An');
    await press(wrapper, 'Tăng 1 điểm cho An');

    expect(fieldValue(wrapper, 'An')).toBe('32');
  });

  it('dùng đúng bước của ván, và nút hiện luôn con số đó', async () => {
    const game = await saveGame({ ...(await seedGame({ zeroSum: false })), pointStep: 10 });
    const { wrapper } = await mountView(RoundEntryView, { route: `/game/${game.id}/round/new` });
    await waitFor(() => wrapper.find('[aria-label="Điểm của An"]').exists());

    expect(wrapper.find('[aria-label="Tăng 10 điểm cho An"]').exists()).toBe(true);
    expect(wrapper.find('[aria-label="Tăng 10 điểm cho An"]').text()).toContain('10');

    await press(wrapper, 'Tăng 10 điểm cho An');
    await press(wrapper, 'Giảm 10 điểm cho An');
    await press(wrapper, 'Giảm 10 điểm cho An');

    expect(fieldValue(wrapper, 'An')).toBe('-10');
  });

  it('All+/All- cộng trừ cho tất cả khi ván không có người cầm cờ', async () => {
    const game = await seedGame({ zeroSum: false });
    const { wrapper } = await mountView(RoundEntryView, { route: `/game/${game.id}/round/new` });
    await waitFor(() => wrapper.text().includes('An'));
    const allButton = (label: string) => wrapper.findAll('button').find((b) => b.text() === label)!;
    await allButton('All+1').trigger('click');
    await allButton('All+1').trigger('click');
    await allButton('All-1').trigger('click');
    for (const name of ['An', 'Bình', 'Chi']) {
      expect(wrapper.find<HTMLInputElement>(`[aria-label="Điểm của ${name}"]`).element.value).toBe('1');
    }
  });
  it('mỗi người chơi có cặp nút riêng, không ảnh hưởng nhau', async () => {
    const game = await seedGame({ zeroSum: false });
    const { wrapper } = await mountView(RoundEntryView, { route: `/game/${game.id}/round/new` });
    await waitFor(() => wrapper.find('[aria-label="Điểm của An"]').exists());

    await press(wrapper, 'Tăng 1 điểm cho Bình');

    expect(fieldValue(wrapper, 'An')).toBe('');
    expect(fieldValue(wrapper, 'Bình')).toBe('1');
  });

  it('điểm bấm bằng nút cũng được kiểm tra zero-sum như điểm gõ tay', async () => {
    const game = await seedGame({ zeroSum: true });
    const { wrapper } = await mountView(RoundEntryView, { route: `/game/${game.id}/round/new` });
    await waitFor(() => wrapper.find('[aria-label="Điểm của An"]').exists());

    await press(wrapper, 'Tăng 1 điểm cho An');
    expect(wrapper.text()).toContain('Còn thiếu');
    expect(saveButton(wrapper).attributes('disabled')).toBeDefined();

    await press(wrapper, 'Giảm 1 điểm cho Bình');
    expect(wrapper.text()).toContain('Đã cân');
    expect(saveButton(wrapper).attributes('disabled')).toBeUndefined();
  });

  it('điểm bấm bằng nút cũng được lưu nháp chống mất', async () => {
    const game = await seedGame({ zeroSum: false });
    const { wrapper } = await mountView(RoundEntryView, { route: `/game/${game.id}/round/new` });
    await waitFor(() => wrapper.find('[aria-label="Điểm của An"]').exists());

    await press(wrapper, 'Giảm 1 điểm cho An');
    await waitFor(async () => (await loadDraft(game.id, 'new', 0)) !== null, {
      label: 'nháp được ghi sau khi bấm nút',
    });

    expect((await loadDraft(game.id, 'new', 0))!.entries[game.players[0]!.id]).toBe(-1);
  });
});
