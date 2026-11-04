/**
 * Bảng điểm dạng văn bản để gửi qua Zalo.
 */

import { describe, it, expect } from 'vitest';
import { scoreboardToText } from '../../src/domain/report';
import { buildGame } from './helpers/gameBuilder';

/** Chuẩn hoá khoảng trắng của Intl để so sánh không phụ thuộc bản ICU. */
function norm(text: string): string {
  return text.replaceAll('\u00a0', ' ').replaceAll('\u202f', ' ');
}

describe('scoreboardToText', () => {
  it('gồm tên ván, số vòng và danh sách theo hạng', () => {
    const game = buildGame({
      players: [['An', 0], ['Bình', 0], ['Chi', 0]],
      rounds: [
        { An: -30, Bình: 10, Chi: 20 },
        { An: 50, Bình: -25, Chi: -25 },
      ],
    });

    const text = norm(scoreboardToText({ ...game, name: 'Tiến lên tối thứ 6' }));

    expect(text).toContain('Tiến lên tối thứ 6');
    expect(text).toContain('2 vòng');
    // An +20 (hạng 1), Chi -5 (hạng 2), Bình -15 (hạng 3)
    const lines = text.split('\n').filter((line) => /^\d+\./u.test(line));
    expect(lines.map((line) => line.trim().replace(/\s+/gu, ' '))).toEqual([
      '1. An +20',
      '2. Chi -5',
      '3. Bình -15',
    ]);
  });

  it('kèm số tiền khi ván có mệnh giá, và ghi rõ mệnh giá ở cuối', () => {
    const game = buildGame({
      players: [['An', 0], ['Bình', 0]],
      rounds: [{ An: -30, Bình: 30 }],
      moneyPerPoint: 1000,
    });

    const text = norm(scoreboardToText(game));

    expect(text).toContain('+30.000 ₫');
    expect(text).toContain('-30.000 ₫');
    expect(text).toContain('(1 điểm = 1.000 ₫)');
  });

  it('ván không quy đổi tiền thì không có dòng tiền nào', () => {
    const game = buildGame({
      players: [['An', 0], ['Bình', 0]],
      rounds: [{ An: -30, Bình: 30 }],
      moneyPerPoint: null,
    });

    expect(scoreboardToText(game)).not.toContain('₫');
  });

  it('một vòng thì nói "1 vòng", không phải "1 vòngs"', () => {
    const game = buildGame({ players: [['An', 0], ['Bình', 0]], rounds: [{ An: -1, Bình: 1 }] });

    expect(scoreboardToText(game)).toContain('1 vòng');
  });

  it('ván chưa có vòng nào vẫn ra được văn bản đọc hiểu', () => {
    const game = buildGame({ players: [['An', 50], ['Bình', 0]] });

    const text = scoreboardToText(game);

    expect(text).toContain('0 vòng');
    expect(text).toContain('An');
  });

  it('điểm bằng nhau thì cùng số hạng', () => {
    const game = buildGame({ players: [['An', 10], ['Bình', 10], ['Chi', 0]] });

    const lines = scoreboardToText(game)
      .split('\n')
      .filter((line) => /^\d+\./u.test(line));

    expect(lines[0]!.startsWith('1.')).toBe(true);
    expect(lines[1]!.startsWith('1.')).toBe(true);
    expect(lines[2]!.startsWith('3.')).toBe(true);
  });

  it('không dùng ký tự vẽ bảng hay emoji — app nhắn tin hiển thị phông tỉ lệ', () => {
    const game = buildGame({
      players: [['An', 0], ['Bình', 0]],
      rounds: [{ An: -1, Bình: 1 }],
      moneyPerPoint: 1000,
    });

    const text = scoreboardToText(game);

    expect(text).not.toMatch(/[|+\-]{3,}/u);
    expect(text).not.toMatch(/\p{Extended_Pictographic}/u);
  });
});
