/**
 * Bảng chi tiết từng vòng chỉ hiện tối đa 8 vòng cùng lúc, nhiều hơn thì cuộn
 * dọc bên trong khung, với hàng tên và hàng tổng dính lại.
 */
import { describe, expect, it } from 'vitest';
import { mount } from '@vue/test-utils';
import { nextTick } from 'vue';
import ScoreTable from '../../src/components/ScoreTable.vue';
import { buildGame } from './helpers/gameBuilder';

function gameWithRounds(count: number, initialScore = 0) {
  return buildGame({
    players: [['An', initialScore], ['Bình', 0]],
    rounds: Array.from({ length: count }, () => ({ An: -1, Bình: 1 })),
  });
}

function scrollBox(count: number, initialScore = 0) {
  const wrapper = mount(ScoreTable, { props: { game: gameWithRounds(count, initialScore) } });
  return wrapper.find<HTMLElement>('[data-testid="score-table-scroll"]').element;
}

describe('ScoreTable — giới hạn 8 vòng nhìn thấy', () => {
  it('tới 8 vòng thì chỉ có trần theo màn hình', () => {
    expect(scrollBox(8).style.maxHeight).toBe('calc(100dvh - 11rem)');
  });

  it('từ 9 vòng thì khung có chiều cao vừa đủ 8 hàng và cuộn được', () => {
    const box = scrollBox(9);
    expect(box.style.maxHeight).toBe('min(100dvh - 11rem, 10px + 22.5rem)');
    expect(box.className).toContain('overflow-auto');
  });

  it('có hàng điểm khởi đầu thì chừa thêm đúng một hàng cho nó', () => {
    expect(scrollBox(12, 100).style.maxHeight).toBe('min(100dvh - 11rem, 11px + 24.75rem)');
  });

  it('tự cuộn xuống vòng mới nhất khi mở và khi có vòng mới, không cuộn khi chỉ sửa điểm', async () => {
    // jsdom không dàn trang nên không có chiều cao thật; giả lập để ghi lại
    // vị trí cuộn mà component đặt.
    const scrolls: number[] = [];
    let height = 500;
    const proto = HTMLElement.prototype;
    Object.defineProperty(proto, 'scrollHeight', { configurable: true, get: () => height });
    Object.defineProperty(proto, 'scrollTop', {
      configurable: true,
      get: () => scrolls.at(-1) ?? 0,
      set: (value: number) => scrolls.push(value),
    });
    try {
      const game = gameWithRounds(12);
      const wrapper = mount(ScoreTable, { props: { game } });
      await nextTick();
      expect(scrolls.at(-1)).toBe(500);

      height = 540;
      await wrapper.setProps({ game: { ...game, rounds: gameWithRounds(13).rounds } });
      expect(scrolls.at(-1)).toBe(540);

      const count = scrolls.length;
      const edited = { ...game, rounds: gameWithRounds(13).rounds.map((r, i) => (i === 2 ? { ...r, entries: { ...r.entries } } : r)) };
      await wrapper.setProps({ game: edited });
      expect(scrolls).toHaveLength(count);
    } finally {
      // Bản gốc nằm trên Element.prototype nên chỉ cần gỡ phần giả lập.
      delete (proto as unknown as Record<string, unknown>).scrollHeight;
      delete (proto as unknown as Record<string, unknown>).scrollTop;
    }
  });

  it('hàng tên và hàng tổng dính lại khi cuộn', () => {
    const wrapper = mount(ScoreTable, { props: { game: gameWithRounds(12) } });
    for (const th of wrapper.findAll('thead th')) expect(th.classes()).toContain('top-0');
    for (const cell of wrapper.findAll('tfoot th, tfoot td')) expect(cell.classes()).toContain('bottom-0');
  });
});
