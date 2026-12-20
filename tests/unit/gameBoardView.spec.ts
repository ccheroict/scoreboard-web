/**
 * Bảng điểm.
 *
 * Kiểm hai điều: con số hiện ra đúng (tổng, hạng), và những phân biệt tinh tế
 * không bị làm mất — "không chơi vòng này" khác "được 0 điểm".
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { setActivePinia, createPinia } from 'pinia';
import GameBoardView from '../../src/views/GameBoardView.vue';
import { deleteAllGames, saveGame } from '../../src/infra/gameRepo';
import { mountView, waitFor } from './helpers/mountView';
import { buildGame, type GameSpec } from './helpers/gameBuilder';

async function openBoard(spec: GameSpec) {
  const game = await saveGame(buildGame(spec));
  const mounted = await mountView(GameBoardView, { route: `/game/${game.id}` });
  await waitFor(() => !mounted.wrapper.text().includes('Đang mở ván'));
  return { game, ...mounted };
}

/** Lấy nội dung các ô của một hàng trong bảng chi tiết, theo nhãn ở đầu hàng. */
function rowCells(wrapper: Awaited<ReturnType<typeof openBoard>>['wrapper'], label: string) {
  const row = wrapper.findAll('tr').find((tr) => tr.find('th').text().startsWith(label));
  if (!row) throw new Error(`Không tìm thấy hàng "${label}"`);
  return row.findAll('td').map((td) => td.text());
}

/** Tên các cột của bảng chi tiết, bỏ phần hạng hiện nhỏ cạnh tên. */
function columnNames(wrapper: Awaited<ReturnType<typeof openBoard>>['wrapper']) {
  return wrapper.findAll('thead th').map((th) => {
    const rank = th.find('sup');
    return rank.exists() ? th.text().replace(rank.text(), '').trim() : th.text();
  });
}

/** Hạng hiện ra cạnh mỗi tên cột, theo đúng thứ tự cột. */
function columnRanks(wrapper: Awaited<ReturnType<typeof openBoard>>['wrapper']) {
  return wrapper
    .findAll('thead th sup [aria-hidden="true"]')
    .map((el) => el.text());
}

beforeEach(async () => {
  setActivePinia(createPinia());
  await deleteAllGames();
});

describe('xếp hạng', () => {
  it('tổng điểm và hạng đúng sau nhiều vòng', async () => {
    const { wrapper } = await openBoard({
      players: [['An', 0], ['Bình', 0], ['Chi', 0]],
      rounds: [
        { An: -30, Bình: 10, Chi: 20 },
        { An: 50, Bình: -25, Chi: -25 },
      ],
    });

    const text = wrapper.text();
    // An: -30+50 = +20 (hạng 1) · Chi: 20-25 = -5 (hạng 2) · Bình: 10-25 = -15 (hạng 3)
    expect(text).toContain('+20');
    expect(text).toContain('-5');
    expect(text).toContain('-15');

    const names = wrapper.findAll('li .truncate').map((el) => el.text());
    expect(names[0]).toContain('An');
  });

  it('điểm bằng nhau thì đồng hạng', async () => {
    const { wrapper } = await openBoard({
      players: [['An', 30], ['Bình', 30], ['Chi', 10]],
    });

    // An và Bình cùng 30 → cùng hạng 1, nên Bình hiện dấu `=` thay vì lặp lại
    // số 1; Chi là hạng 3. Chi tiết cách hiện ở `standingsList.spec.ts`.
    const ranks = wrapper.findAll('li span.w-7').map((cell) => {
      const visible = cell.find('[aria-hidden="true"]');
      return visible.exists() ? visible.text() : cell.text();
    });
    expect(ranks).toEqual(['1', '=', '3']);
  });

  it('hạng hiện cạnh tên cột, đồng hạng đánh dấu bằng "="', async () => {
    const { wrapper } = await openBoard({
      players: [['An', 30], ['Bình', 30], ['Chi', 10]],
    });

    // Cột xếp theo thứ tự lập ván nên không gộp đồng hạng theo dòng như bảng xếp
    // hạng được: cả An và Bình đều phải tự mang dấu `=`.
    expect(columnRanks(wrapper)).toEqual(['=1', '=1', '3']);
  });

  it('người đồng hạng xếp theo thứ tự được thêm vào ván, không theo tên', async () => {
    const { wrapper } = await openBoard({
      players: [['Chi', 10], ['An', 10], ['Bình', 10]],
    });

    const names = wrapper.findAll('li .truncate').map((el) => el.text());
    expect(names).toEqual(['Chi', 'An', 'Bình']);
  });

  it('tổng âm màu đỏ, 0 màu vàng, dương màu xanh', async () => {
    const { wrapper } = await openBoard({
      players: [['An', 5], ['Bình', 0], ['Chi', -5]],
    });

    const totals = wrapper.findAll('li span.text-xl').map((el) => el.classes());
    expect(totals[0]).toContain('text-score-pos');
    expect(totals[1]).toContain('text-score-zero');
    expect(totals[2]).toContain('text-score-neg');
  });

  it('chế độ điểm thấp: bảng xếp hạng đảo chiều nhưng cột chi tiết giữ nguyên', async () => {
    const { wrapper } = await openBoard({
      players: [['An', 0], ['Bình', 0], ['Chi', 0]],
      rounds: [{ An: 30, Bình: -20, Chi: -10 }],
      scoreOrder: 'low-to-high',
    });

    const rankingNames = wrapper.findAll('li .truncate').map((el) => el.text());
    expect(rankingNames.slice(0, 3)).toEqual(['Bình', 'Chi', 'An']);

    // Bảng chi tiết luôn giữ thứ tự lập ván, không nhảy cột sau mỗi vòng.
    expect(columnNames(wrapper)).toEqual(['Vòng', 'An', 'Bình', 'Chi']);
    // Chiều xếp hạng đảo, nên hạng cạnh tên cũng đảo theo: An cao điểm nhất là hạng 3.
    expect(columnRanks(wrapper)).toEqual(['3', '1', '2']);
    expect(wrapper.text()).toContain('điểm thấp xếp trước');
  });

  it('điểm khởi đầu riêng được cộng vào tổng', async () => {
    const { wrapper } = await openBoard({
      players: [['An', 100], ['Bình', 20]],
      rounds: [{ An: -30, Bình: 30 }],
    });

    expect(wrapper.text()).toContain('+70');
    expect(wrapper.text()).toContain('+50');
  });
});

describe('bảng chi tiết từng vòng', () => {
  it('một cột cho mỗi người, một hàng cho mỗi vòng, hàng tổng ở cuối', async () => {
    const { wrapper } = await openBoard({
      players: [['An', 0], ['Bình', 0]],
      rounds: [{ An: -10, Bình: 10 }, { An: -20, Bình: 20 }],
    });

    const headers = columnNames(wrapper);
    expect(headers).toEqual(['Vòng', 'An', 'Bình']);

    expect(rowCells(wrapper, '1')).toEqual(['-10', '+10']);
    expect(rowCells(wrapper, '2')).toEqual(['-20', '+20']);
    expect(rowCells(wrapper, 'Tổng')).toEqual(['-30', '+30']);
  });

  it('người không chơi vòng đó để ô rỗng, người được 0 điểm hiện số 0', async () => {
    const { wrapper } = await openBoard({
      players: [['An', 0], ['Bình', 0], ['Chi', 0, 1]],
      rounds: [{ An: -10, Bình: 10 }, { An: 0, Bình: 5, Chi: -5 }],
    });

    // Vòng 1: Chi chưa vào ván → ô rỗng.
    expect(rowCells(wrapper, '1')).toEqual(['-10', '+10', '']);
    // Vòng 2: An được 0 điểm → hiện "0", không phải ô rỗng.
    expect(rowCells(wrapper, '2')).toEqual(['0', '+5', '-5']);
  });

  it('hàng khởi đầu chỉ xuất hiện khi có người bắt đầu khác 0', async () => {
    const plain = await openBoard({
      players: [['An', 0], ['Bình', 0]],
      rounds: [{ An: -10, Bình: 10 }],
    });
    expect(plain.wrapper.text()).not.toContain('Khởi đầu');

    setActivePinia(createPinia());
    await deleteAllGames();

    const withInitial = await openBoard({
      players: [['An', 100], ['Bình', 0]],
      rounds: [{ An: -10, Bình: 10 }],
    });
    expect(rowCells(withInitial.wrapper, 'Khởi đầu')).toEqual(['100', '0']);
  });

  it('ghi chú của vòng hiện cạnh số vòng', async () => {
    const game = buildGame({ players: [['An', 0], ['Bình', 0]], rounds: [{ An: -10, Bình: 10 }] });
    game.rounds[0]!.note = 'tới trắng';
    await saveGame(game);

    const { wrapper } = await mountView(GameBoardView, { route: `/game/${game.id}` });
    await waitFor(() => wrapper.text().includes('tới trắng'));

    expect(wrapper.text()).toContain('tới trắng');
  });

  it('ván chưa có vòng nào thì nói rõ, không hiện bảng rỗng không lời', async () => {
    const { wrapper } = await openBoard({ players: [['An', 0], ['Bình', 0]] });

    expect(wrapper.text()).toContain('Chưa có vòng nào');
  });
});

describe('luật của ván', () => {
  it('nhắc lại chế độ zero-sum đang bật hay tắt', async () => {
    const on = await openBoard({ players: [['An', 0], ['Bình', 0]], zeroSum: true });
    expect(on.wrapper.text()).toContain('tổng mỗi vòng = 0');

    setActivePinia(createPinia());
    await deleteAllGames();

    const off = await openBoard({ players: [['An', 0], ['Bình', 0]], zeroSum: false });
    expect(off.wrapper.text()).toContain('không ràng buộc tổng vòng');
  });
});

describe('ván không tồn tại', () => {
  it('nói rõ không tìm thấy thay vì hiện trang trắng', async () => {
    const { wrapper } = await mountView(GameBoardView, { route: '/game/mã-không-có' });
    await waitFor(() => wrapper.text().includes('Không tìm thấy'));

    expect(wrapper.text()).toContain('Không tìm thấy ván này');
  });
});
