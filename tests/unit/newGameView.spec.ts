/**
 * Form lập ván mới.
 *
 * Trọng tâm: form không cho tạo ván vô nghĩa, và những dòng người chơi để trống
 * không biến thành lỗi vô cớ.
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { flushPromises } from '@vue/test-utils';
import NewGameView from '../../src/views/NewGameView.vue';
import { deleteAllGames, listGames } from '../../src/infra/gameRepo';
import { clickByText, fillByLabel, mountView, waitFor } from './helpers/mountView';

beforeEach(async () => {
  await deleteAllGames();
});

async function openStep2(wrapper: Awaited<ReturnType<typeof mountView>>['wrapper']) {
  await fillByLabel(wrapper, 'game-name', 'Tiến lên tối thứ 6');
  await clickByText(wrapper, 'Tiếp: thêm người chơi');
}

describe('bước 1 — luật của ván', () => {
  it('chưa đặt tên thì không đi tiếp được', async () => {
    const { wrapper } = await mountView(NewGameView, { route: '/game/new' });

    await clickByText(wrapper, 'Tiếp: thêm người chơi');

    expect(wrapper.text()).toContain('Hãy đặt tên cho ván chơi');
    expect(wrapper.text()).toContain('Bắt buộc tổng điểm mỗi vòng = 0');
  });

  it('không mắng người dùng trước khi họ bấm gì', async () => {
    const { wrapper } = await mountView(NewGameView, { route: '/game/new' });

    expect(wrapper.text()).not.toContain('Hãy đặt tên cho ván chơi');
  });

  it('có tên thì sang bước thêm người chơi', async () => {
    const { wrapper } = await mountView(NewGameView, { route: '/game/new' });

    await openStep2(wrapper);

    expect(wrapper.find('[aria-label="Tên người chơi 1"]').exists()).toBe(true);
    expect(wrapper.find('[aria-label="Tên người chơi 4"]').exists()).toBe(true);
  });

  it('mệnh giá tiền chỉ hiện khi bật quy đổi', async () => {
    const { wrapper } = await mountView(NewGameView, { route: '/game/new' });

    expect(wrapper.find('[aria-label="Số tiền cho một điểm"]').exists()).toBe(false);

    await clickByText(wrapper, 'Quy đổi điểm thành tiền');

    expect(wrapper.find('[aria-label="Số tiền cho một điểm"]').exists()).toBe(true);
  });

  it('nút mệnh giá nhanh điền sẵn số tiền và hiện ví dụ', async () => {
    const { wrapper } = await mountView(NewGameView, { route: '/game/new' });
    await clickByText(wrapper, 'Quy đổi điểm thành tiền');

    await clickByText(wrapper, '2.000');
    await flushPromises();

    expect(wrapper.text()).toContain('10 điểm =');
  });
});

describe('bước 2 — người chơi', () => {
  it('ít hơn hai người có tên thì chặn', async () => {
    const { wrapper } = await mountView(NewGameView, { route: '/game/new' });
    await openStep2(wrapper);

    await fillByLabel(wrapper, 'Tên người chơi 1', 'An');
    await clickByText(wrapper, 'Bắt đầu ván');

    expect(wrapper.text()).toContain('Cần ít nhất 2 người chơi');
    expect((await listGames('guest')).games).toHaveLength(0);
  });

  it('trùng tên thì chặn và gợi ý cách phân biệt', async () => {
    const { wrapper } = await mountView(NewGameView, { route: '/game/new' });
    await openStep2(wrapper);

    await fillByLabel(wrapper, 'Tên người chơi 1', 'An');
    await fillByLabel(wrapper, 'Tên người chơi 2', 'an');
    await clickByText(wrapper, 'Bắt đầu ván');

    expect(wrapper.text()).toContain('Đã có người tên');
    expect((await listGames('guest')).games).toHaveLength(0);
  });

  it('thêm được dòng người chơi', async () => {
    const { wrapper } = await mountView(NewGameView, { route: '/game/new' });
    await openStep2(wrapper);

    await clickByText(wrapper, 'Thêm người chơi');

    expect(wrapper.find('[aria-label="Tên người chơi 5"]').exists()).toBe(true);
  });

  it('tạo ván: bỏ dòng trống, giữ điểm khởi đầu riêng từng người', async () => {
    const { wrapper, router } = await mountView(NewGameView, { route: '/game/new' });
    await openStep2(wrapper);

    await fillByLabel(wrapper, 'Tên người chơi 1', 'An');
    await fillByLabel(wrapper, 'Điểm khởi đầu của người chơi 1', '100');
    await fillByLabel(wrapper, 'Tên người chơi 2', 'Bình');
    await fillByLabel(wrapper, 'Điểm khởi đầu của người chơi 2', '-50');
    await fillByLabel(wrapper, 'Tên người chơi 3', 'Chi');
    // Dòng 4 cố tình để trống.

    await clickByText(wrapper, 'Bắt đầu ván');
    await waitFor(() => router.currentRoute.value.name === 'game', {
      label: 'chuyển sang bảng điểm sau khi tạo ván',
    });

    const { games } = await listGames('guest');
    expect(games).toHaveLength(1);
    const game = games[0]!;
    expect(game.name).toBe('Tiến lên tối thứ 6');
    expect(game.zeroSum).toBe(true);
    expect(game.players.map((p) => [p.name, p.initialScore])).toEqual([
      ['An', 100],
      ['Bình', -50],
      ['Chi', 0],
    ]);
    expect(router.currentRoute.value.params.id).toBe(game.id);
  });

  it('tắt zero-sum thì ván được lưu với chế độ tắt', async () => {
    const { wrapper } = await mountView(NewGameView, { route: '/game/new' });
    await clickByText(wrapper, 'Bắt buộc tổng điểm mỗi vòng = 0');
    await openStep2(wrapper);

    await fillByLabel(wrapper, 'Tên người chơi 1', 'An');
    await fillByLabel(wrapper, 'Tên người chơi 2', 'Bình');
    await clickByText(wrapper, 'Bắt đầu ván');

    expect((await listGames('guest')).games[0]!.zeroSum).toBe(false);
  });

  it('bật quy đổi tiền thì mệnh giá được lưu vào ván', async () => {
    const { wrapper } = await mountView(NewGameView, { route: '/game/new' });
    await clickByText(wrapper, 'Quy đổi điểm thành tiền');
    await fillByLabel(wrapper, 'Số tiền cho một điểm', '5000');
    await openStep2(wrapper);

    await fillByLabel(wrapper, 'Tên người chơi 1', 'An');
    await fillByLabel(wrapper, 'Tên người chơi 2', 'Bình');
    await clickByText(wrapper, 'Bắt đầu ván');

    expect((await listGames('guest')).games[0]!.moneyPerPoint).toBe(5000);
  });
});

describe('bước tăng/giảm điểm', () => {
  async function createWithStep(step: number | null) {
    const { wrapper } = await mountView(NewGameView, { route: '/game/new' });
    await fillByLabel(wrapper, 'game-name', 'Ván kiểm tra');

    if (step !== null) {
      await wrapper.find(`[aria-label="Bước ${step} điểm"]`).trigger('click');
    }

    await clickByText(wrapper, 'Tiếp: thêm người chơi');
    await fillByLabel(wrapper, 'Tên người chơi 1', 'An');
    await fillByLabel(wrapper, 'Tên người chơi 2', 'Bình');
    await clickByText(wrapper, 'Bắt đầu ván');
    await waitFor(async () => (await listGames('guest')).games.length === 1);

    return (await listGames('guest')).games[0]!;
  }

  it('mặc định là bước 1', async () => {
    const { wrapper } = await mountView(NewGameView, { route: '/game/new' });

    expect(wrapper.find('[aria-label="Bước 1 điểm"]').attributes('aria-pressed')).toBe('true');
    expect(await createWithStep(null).then((game) => game.pointStep)).toBe(1);
  });

  it('chọn bước khác thì ván được lưu với bước đó', async () => {
    expect((await createWithStep(10)).pointStep).toBe(10);
  });

  it('đủ các lựa chọn 1, 5, 10, 25', async () => {
    const { wrapper } = await mountView(NewGameView, { route: '/game/new' });

    for (const option of [1, 5, 10, 25]) {
      expect(wrapper.find(`[aria-label="Bước ${option} điểm"]`).exists()).toBe(true);
    }
  });

  it('chỉ nút đang chọn được đánh dấu', async () => {
    const { wrapper } = await mountView(NewGameView, { route: '/game/new' });

    await wrapper.find('[aria-label="Bước 5 điểm"]').trigger('click');

    expect(wrapper.find('[aria-label="Bước 5 điểm"]').attributes('aria-pressed')).toBe('true');
    expect(wrapper.find('[aria-label="Bước 1 điểm"]').attributes('aria-pressed')).toBe('false');
  });
});

describe('cách xếp hạng', () => {
  it('mặc định chọn điểm cao xếp trước', async () => {
    const { wrapper } = await mountView(NewGameView, { route: '/game/new' });

    expect(wrapper.find('[aria-label="Điểm cao xếp trước"]').attributes('aria-pressed')).toBe(
      'true',
    );
    expect(wrapper.find('[aria-label="Điểm thấp xếp trước"]').attributes('aria-pressed')).toBe(
      'false',
    );
  });

  it('chọn điểm thấp xếp trước thì lưu đúng chế độ vào ván', async () => {
    const { wrapper } = await mountView(NewGameView, { route: '/game/new' });
    await fillByLabel(wrapper, 'game-name', 'Golf');
    await wrapper.find('[aria-label="Điểm thấp xếp trước"]').trigger('click');
    await clickByText(wrapper, 'Tiếp: thêm người chơi');
    await fillByLabel(wrapper, 'Tên người chơi 1', 'An');
    await fillByLabel(wrapper, 'Tên người chơi 2', 'Bình');
    await clickByText(wrapper, 'Bắt đầu ván');
    await waitFor(async () => (await listGames('guest')).games.length === 1);

    expect((await listGames('guest')).games[0]!.scoreOrder).toBe('low-to-high');
  });
});
