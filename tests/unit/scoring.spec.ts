/**
 * Luật tính điểm — đặc tả thực thi được.
 *
 * Đọc hết tên các test trong file này là hiểu trọn bộ luật của app: điểm cộng
 * dồn thế nào, ai được tính vào vòng nào, và khi nào một vòng bị chặn không cho
 * lưu.
 */

import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import {
  applyStep,
  balanceOnto,
  computeStandings,
  roundSum,
  remainingToZero,
  participantsOf,
  playsInRound,
  validateRound,
  isRoundValid,
  reindexRounds,
  draftToEntries,
} from '../../src/domain/scoring';
import type { RoundDraft } from '../../src/domain/types';
import { buildGame, playerId, standingOf } from './helpers/gameBuilder';

describe('computeStandings — cộng điểm', () => {
  it('ván chưa có vòng nào: tổng bằng đúng điểm khởi đầu của từng người', () => {
    const game = buildGame({ players: [['An', 100], ['Bình', 0], ['Chi', -50]] });

    const standings = computeStandings(game);

    expect(standingOf(standings, 'An').total).toBe(100);
    expect(standingOf(standings, 'Bình').total).toBe(0);
    expect(standingOf(standings, 'Chi').total).toBe(-50);
    expect(standingOf(standings, 'An').roundsPlayed).toBe(0);
  });

  it('cộng dồn điểm âm và dương qua nhiều vòng', () => {
    const game = buildGame({
      players: [['An', 0], ['Bình', 0]],
      rounds: [
        { An: -30, Bình: 30 },
        { An: 50, Bình: -50 },
      ],
    });

    const standings = computeStandings(game);

    expect(standingOf(standings, 'An').total).toBe(20);
    expect(standingOf(standings, 'Bình').total).toBe(-20);
  });

  it('điểm khởi đầu khác nhau vẫn được cộng vào tổng', () => {
    const game = buildGame({
      players: [['An', 100], ['Bình', 20]],
      rounds: [{ An: -30, Bình: 30 }],
    });

    const standings = computeStandings(game);

    expect(standingOf(standings, 'An')).toMatchObject({ initialScore: 100, delta: -30, total: 70 });
    expect(standingOf(standings, 'Bình')).toMatchObject({ initialScore: 20, delta: 30, total: 50 });
  });

  it('ghi 0 điểm vẫn tính là đã chơi vòng đó', () => {
    const game = buildGame({
      players: [['An', 0], ['Bình', 0]],
      rounds: [{ An: 0, Bình: 0 }],
    });

    expect(standingOf(computeStandings(game), 'An').roundsPlayed).toBe(1);
  });

  it('người vào giữa ván chỉ được tính từ vòng họ tham gia', () => {
    // Chi vào từ vòng thứ 3 (index 2) với 200 điểm khởi đầu.
    const game = buildGame({
      players: [['An', 0], ['Bình', 0], ['Chi', 200, 2]],
      rounds: [
        { An: -10, Bình: 10 },
        { An: -10, Bình: 10 },
        { An: -10, Bình: -10, Chi: 20 },
      ],
    });

    const standings = computeStandings(game);

    expect(standingOf(standings, 'Chi')).toMatchObject({ delta: 20, total: 220, roundsPlayed: 1 });
    expect(standingOf(standings, 'An').roundsPlayed).toBe(3);
  });

  it('người đã rời ván giữ nguyên tổng điểm và vẫn có trong bảng', () => {
    const game = buildGame({
      players: [['An', 0], ['Bình', 0], ['Chi', 0, 0, 0]], // Chi chỉ chơi vòng đầu
      rounds: [
        { An: -20, Bình: 10, Chi: 10 },
        { An: 15, Bình: -15 },
      ],
    });

    const standings = computeStandings(game);

    expect(standings).toHaveLength(3);
    expect(standingOf(standings, 'Chi')).toMatchObject({ total: 10, roundsPlayed: 1 });
  });

  it('giữ nguyên thứ tự người chơi của ván để khớp với cột trong bảng điểm', () => {
    const game = buildGame({
      players: [['An', 0], ['Bình', 99], ['Chi', 0]],
    });

    expect(computeStandings(game).map((s) => s.name)).toEqual(['An', 'Bình', 'Chi']);
  });
});

describe('computeStandings — xếp hạng', () => {
  it('mặc định xếp điểm cao xuống thấp', () => {
    const game = buildGame({ players: [['An', 10], ['Bình', 30], ['Chi', 20]] });

    const standings = computeStandings(game);

    expect(standingOf(standings, 'Bình').rank).toBe(1);
    expect(standingOf(standings, 'Chi').rank).toBe(2);
    expect(standingOf(standings, 'An').rank).toBe(3);
  });

  it('chế độ điểm thấp trước: điểm thấp nhất là hạng 1', () => {
    const game = buildGame({
      players: [['An', 10], ['Bình', 30], ['Chi', 20]],
      scoreOrder: 'low-to-high',
    });

    const standings = computeStandings(game);

    expect(standingOf(standings, 'An').rank).toBe(1);
    expect(standingOf(standings, 'Chi').rank).toBe(2);
    expect(standingOf(standings, 'Bình').rank).toBe(3);
  });

  it('điểm bằng nhau thì đồng hạng, và hạng kế tiếp bị bỏ qua ở chế độ điểm cao', () => {
    const game = buildGame({ players: [['An', 30], ['Bình', 30], ['Chi', 10]] });

    const standings = computeStandings(game);

    expect(standingOf(standings, 'An').rank).toBe(1);
    expect(standingOf(standings, 'Bình').rank).toBe(1);
    expect(standingOf(standings, 'Chi').rank).toBe(3);
  });

  it('điểm bằng nhau vẫn đồng hạng ở chế độ điểm thấp', () => {
    const game = buildGame({
      players: [['An', 10], ['Bình', 10], ['Chi', 30]],
      scoreOrder: 'low-to-high',
    });

    const standings = computeStandings(game);

    expect(standingOf(standings, 'An').rank).toBe(1);
    expect(standingOf(standings, 'Bình').rank).toBe(1);
    expect(standingOf(standings, 'Chi').rank).toBe(3);
  });

  it('thứ hạng tự đổi sau khi điểm vòng mới làm người khác vượt lên', () => {
    const before = buildGame({
      players: [['An', 0], ['Bình', 0]],
      rounds: [{ An: 10, Bình: -10 }],
      scoreOrder: 'high-to-low',
    });
    expect(standingOf(computeStandings(before), 'An').rank).toBe(1);

    const after = buildGame({
      players: [['An', 0], ['Bình', 0]],
      rounds: [{ An: 10, Bình: -10 }, { An: -30, Bình: 30 }],
      scoreOrder: 'high-to-low',
    });

    expect(standingOf(computeStandings(after), 'Bình').rank).toBe(1);
    expect(standingOf(computeStandings(after), 'An').rank).toBe(2);
  });
});

describe('roundSum và remainingToZero', () => {
  it('tổng của vòng rỗng là 0', () => {
    expect(roundSum({})).toBe(0);
  });

  it('cộng mọi điểm trong vòng, kể cả điểm âm', () => {
    expect(roundSum({ a: -30, b: 10, c: 20 })).toBe(0);
    expect(roundSum({ a: -30, b: 10, c: 10 })).toBe(-10);
  });

  it('bỏ qua ô đang để trống khi tính tổng vòng đang nhập', () => {
    expect(roundSum({ a: -30, b: null, c: 10 })).toBe(-20);
  });

  it('remainingToZero là số cần thêm để tổng về 0', () => {
    expect(remainingToZero({ a: 15 })).toBe(-15);
    expect(remainingToZero({ a: -30, b: 10 })).toBe(20);
    expect(remainingToZero({ a: -30, b: 30 })).toBe(0);
  });
});

describe('participantsOf — ai được ghi điểm ở vòng nào', () => {
  const game = buildGame({
    players: [
      ['An', 0], // chơi từ đầu, chưa rời
      ['Bình', 0, 2], // vào từ vòng index 2
      ['Chi', 0, 0, 1], // rời sau vòng index 1
    ],
  });

  it('vòng đầu: chỉ những người đã có mặt', () => {
    expect(participantsOf(game, 0).map((p) => p.name)).toEqual(['An', 'Chi']);
  });

  it('vòng người mới vào: có cả người mới, không còn người đã rời', () => {
    expect(participantsOf(game, 2).map((p) => p.name)).toEqual(['An', 'Bình']);
  });

  it('playsInRound đúng ở hai đầu khoảng tham gia', () => {
    const chi = game.players[2]!;
    expect(playsInRound(chi, 1)).toBe(true);
    expect(playsInRound(chi, 2)).toBe(false);

    const binh = game.players[1]!;
    expect(playsInRound(binh, 1)).toBe(false);
    expect(playsInRound(binh, 2)).toBe(true);
  });
});

describe('validateRound — khi nào chặn lưu vòng', () => {
  const twoPlayers = buildGame({ players: [['An', 0], ['Bình', 0]], zeroSum: true });

  function draft(entries: Record<string, number | null>, index = 0): RoundDraft {
    return {
      index,
      entries: Object.fromEntries(Object.entries(entries).map(([n, v]) => [playerId(n), v])),
      note: '',
    };
  }

  it('zero-sum bật, tổng bằng 0: lưu được', () => {
    expect(validateRound(twoPlayers, draft({ An: -30, Bình: 30 }))).toEqual([]);
    expect(isRoundValid(twoPlayers, draft({ An: -30, Bình: 30 }))).toBe(true);
  });

  it('zero-sum bật, tổng khác 0: chặn, và nói rõ còn thiếu bao nhiêu', () => {
    const issues = validateRound(twoPlayers, draft({ An: -30, Bình: 10 }));

    expect(issues).toHaveLength(1);
    expect(issues[0]!.code).toBe('NOT_ZERO_SUM');
    // Nêu cả tổng hiện tại và số còn thiếu, để trọng tài biết phải sửa bao nhiêu.
    expect(issues[0]!.message).toContain('-20');
    expect(issues[0]!.message).toContain('+20');
  });

  it('zero-sum tắt: tổng khác 0 vẫn lưu được', () => {
    const relaxed = buildGame({ players: [['An', 0], ['Bình', 0]], zeroSum: false });

    expect(validateRound(relaxed, draft({ An: -30, Bình: 10 }))).toEqual([]);
  });

  it('chưa ghi điểm cho ai: chặn', () => {
    const issues = validateRound(twoPlayers, draft({ An: null, Bình: null }));

    expect(issues.map((i) => i.code)).toEqual(['EMPTY_ROUND']);
  });

  it('điểm không phải số nguyên: chặn và nêu tên người chơi', () => {
    const issues = validateRound(twoPlayers, draft({ An: 10.5, Bình: -10.5 }));

    expect(issues.some((i) => i.code === 'NOT_INTEGER' && i.message.includes('An'))).toBe(true);
    expect(issues.some((i) => i.playerId === playerId('Bình'))).toBe(true);
  });

  it('điểm là NaN hoặc vô cực: chặn', () => {
    expect(validateRound(twoPlayers, draft({ An: Number.NaN })).map((i) => i.code)).toContain(
      'NOT_INTEGER',
    );
    expect(
      validateRound(twoPlayers, draft({ An: Number.POSITIVE_INFINITY })).map((i) => i.code),
    ).toContain('NOT_INTEGER');
  });

  it('ghi điểm cho người không có trong ván: chặn', () => {
    const issues = validateRound(twoPlayers, {
      index: 0,
      entries: { 'p:NgườiLạ': 10, [playerId('An')]: -10 },
      note: '',
    });

    expect(issues.map((i) => i.code)).toContain('UNKNOWN_PLAYER');
  });

  it('ghi điểm cho người chưa vào ván ở vòng đó: chặn', () => {
    const game = buildGame({
      players: [['An', 0], ['Bình', 0], ['Chi', 0, 2]],
      zeroSum: true,
    });

    const issues = validateRound(game, draft({ An: -20, Bình: 10, Chi: 10 }, 0));

    expect(issues.some((i) => i.code === 'NOT_YET_JOINED' && i.message.includes('Chi'))).toBe(true);
  });

  it('ghi điểm cho người đã rời ván: chặn', () => {
    const game = buildGame({
      players: [['An', 0], ['Bình', 0], ['Chi', 0, 0, 0]],
      zeroSum: true,
    });

    const issues = validateRound(game, draft({ An: -20, Bình: 10, Chi: 10 }, 1));

    expect(issues.some((i) => i.code === 'ALREADY_LEFT' && i.message.includes('Chi'))).toBe(true);
  });

  it('vẫn sửa được vòng cũ của người đã rời ván', () => {
    // Chi chơi vòng 0 rồi rời. Sửa lại chính vòng 0 phải hợp lệ.
    const game = buildGame({
      players: [['An', 0], ['Bình', 0], ['Chi', 0, 0, 0]],
      zeroSum: true,
      rounds: [{ An: -20, Bình: 10, Chi: 10 }],
    });

    expect(validateRound(game, draft({ An: -30, Bình: 10, Chi: 20 }, 0))).toEqual([]);
  });

  it('zero-sum chỉ xét những người thực sự ghi điểm trong vòng', () => {
    // Ván 4 người nhưng vòng này chỉ 2 người chơi, cân nhau là đủ.
    const game = buildGame({
      players: [['An', 0], ['Bình', 0], ['Chi', 0], ['Dũng', 0]],
      zeroSum: true,
    });

    expect(validateRound(game, draft({ An: -25, Bình: 25 }))).toEqual([]);
  });
});

describe('applyStep — nút tăng/giảm điểm', () => {
  it('cộng và trừ theo bước', () => {
    expect(applyStep(10, 5)).toBe(15);
    expect(applyStep(10, -5)).toBe(5);
  });

  it('ô trống được coi là 0, nên bấm là có điểm ngay', () => {
    expect(applyStep(null, 5)).toBe(5);
    expect(applyStep(null, -5)).toBe(-5);
    expect(applyStep(undefined, 1)).toBe(1);
  });

  it('đi qua 0 sang số âm bình thường', () => {
    expect(applyStep(3, -5)).toBe(-2);
  });

  it('về đúng 0 chứ không ra -0', () => {
    const result = applyStep(5, -5);

    expect(result).toBe(0);
    expect(Object.is(result, -0)).toBe(false);
  });
});

describe('balanceOnto — dồn phần còn lại cho một người', () => {
  it('đặt điểm của người nhận sao cho tổng về 0', () => {
    const balanced = balanceOnto({ a: 10, b: 10, c: null }, 'c');

    expect(balanced.c).toBe(-20);
    expect(roundSum(balanced)).toBe(0);
  });

  it('thay điểm cũ của người nhận chứ không cộng dồn', () => {
    const balanced = balanceOnto({ a: 10, b: 10, c: 999 }, 'c');

    expect(balanced.c).toBe(-20);
  });

  it('tổng đã bằng 0 thì người nhận được 0, không phải -0', () => {
    const balanced = balanceOnto({ a: -10, b: 10, c: null }, 'c');

    expect(balanced.c).toBe(0);
    expect(Object.is(balanced.c, -0)).toBe(false);
  });

  it('không sửa đối tượng truyền vào', () => {
    const entries = { a: 10, b: null };
    balanceOnto(entries, 'b');

    expect(entries.b).toBeNull();
  });
});

describe('reindexRounds — đánh lại số vòng sau khi xoá', () => {
  it('đánh số liên tục từ 0 theo đúng thứ tự hiện có', () => {
    const game = buildGame({
      players: [['An', 0], ['Bình', 0]],
      rounds: [{ An: 1, Bình: -1 }, { An: 2, Bình: -2 }, { An: 3, Bình: -3 }],
    });
    const withoutMiddle = game.rounds.filter((r) => r.index !== 1);

    const reindexed = reindexRounds(withoutMiddle);

    expect(reindexed.map((r) => r.index)).toEqual([0, 1]);
    // Dữ liệu điểm không bị xê dịch khi đánh lại số.
    expect(reindexed[1]!.entries[playerId('An')]).toBe(3);
  });

  it('không sửa mảng gốc', () => {
    const rounds = buildGame({
      players: [['An', 0]],
      rounds: [{ An: 0 }, { An: 0 }],
    }).rounds.slice(1);

    reindexRounds(rounds);

    expect(rounds[0]!.index).toBe(1);
  });
});

describe('draftToEntries — chốt vòng đang nhập', () => {
  it('bỏ các ô để trống, giữ lại số 0', () => {
    expect(draftToEntries({ a: 10, b: null, c: 0 })).toEqual({ a: 10, c: 0 });
  });
});

describe('bất biến của chế độ zero-sum', () => {
  it('mọi vòng cân nhau thì tổng điểm toàn ván luôn bằng tổng điểm khởi đầu', () => {
    const arbBalancedGame = fc
      .record({
        initialScores: fc.array(fc.integer({ min: -500, max: 500 }), { minLength: 2, maxLength: 6 }),
        rounds: fc.array(fc.array(fc.integer({ min: -200, max: 200 }), { minLength: 2, maxLength: 6 }), {
          maxLength: 10,
        }),
      })
      .map(({ initialScores, rounds }) => {
        const players = initialScores.map((score, i) => [`P${i}`, score] as [string, number]);

        // Mỗi vòng: lấy điểm ngẫu nhiên cho n-1 người, người cuối nhận phần bù
        // để tổng về 0 — đúng cách trọng tài nhập trong thực tế.
        const balanced = rounds.map((raw) => {
          const points = raw.slice(0, initialScores.length);
          while (points.length < initialScores.length) points.push(0);
          const head = points.slice(0, -1);
          const last = -head.reduce((a, b) => a + b, 0);
          return Object.fromEntries([...head, last].map((p, i) => [`P${i}`, p]));
        });

        return buildGame({ players, rounds: balanced, zeroSum: true });
      });

    fc.assert(
      fc.property(arbBalancedGame, (game) => {
        const standings = computeStandings(game);
        const totalNow = standings.reduce((sum, s) => sum + s.total, 0);
        const totalAtStart = game.players.reduce((sum, p) => sum + p.initialScore, 0);

        expect(totalNow).toBe(totalAtStart);
        // và mọi vòng đều phải được coi là hợp lệ
        for (const round of game.rounds) {
          expect(isRoundValid(game, { index: round.index, entries: round.entries, note: '' })).toBe(
            true,
          );
        }
      }),
      { numRuns: 200 },
    );
  });
});
