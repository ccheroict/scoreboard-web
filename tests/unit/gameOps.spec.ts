/**
 * Lập ván mới: tạo bản ghi và kiểm tra form.
 */

import { describe, it, expect } from 'vitest';
import {
  DEFAULT_POINT_STEP,
  DEFAULT_SCORE_ORDER,
  POINT_STEP_OPTIONS,
  addPlayer,
  createGame,
  draftFromRound,
  emptyDraftFor,
  markPlayerLeft,
  rejoinPlayer,
  removeRound,
  renameGame,
  upsertRound,
  validateNewGame,
  validateNewPlayer,
  type NewGameInput,
} from '../../src/domain/gameOps';
import { SCHEMA_VERSION } from '../../src/domain/schema';
import { computeStandings, isRoundValid, participantsOf } from '../../src/domain/scoring';
import { buildGame, playerId, standingNamed, standingOf } from './helpers/gameBuilder';

function input(overrides: Partial<NewGameInput> = {}): NewGameInput {
  return {
    name: 'Tiến lên tối thứ 6',
    ownerKey: 'guest',
    zeroSum: true,
    moneyPerPoint: 1000,
    players: [
      { name: 'An', initialScore: 0 },
      { name: 'Bình', initialScore: 0 },
    ],
    ...overrides,
  };
}

describe('createGame', () => {
  it('ván mới bắt đầu ở trạng thái đang chơi và chưa có vòng nào', () => {
    const game = createGame(input(), 1_700_000_000_000);

    expect(game.status).toBe('active');
    expect(game.rounds).toEqual([]);
    expect(game.schemaVersion).toBe(SCHEMA_VERSION);
    expect(game.createdAt).toBe(1_700_000_000_000);
    expect(game.updatedAt).toBe(1_700_000_000_000);
  });

  it('mọi người chơi ban đầu đều tham gia từ vòng đầu và chưa rời ván', () => {
    const game = createGame(input(), 1);

    for (const player of game.players) {
      expect(player.joinedAtRound).toBe(0);
      expect(player.leftAfterRound).toBeNull();
    }
  });

  it('giữ điểm khởi đầu riêng của từng người, kể cả điểm âm', () => {
    const game = createGame(
      input({
        players: [
          { name: 'An', initialScore: 100 },
          { name: 'Bình', initialScore: -50 },
        ],
      }),
      1,
    );

    expect(game.players.map((p) => p.initialScore)).toEqual([100, -50]);
  });

  it('cắt khoảng trắng thừa ở tên ván và tên người chơi', () => {
    const game = createGame(input({ name: '  Phỏm  ', players: [{ name: ' An ', initialScore: 0 }] }), 1);

    expect(game.name).toBe('Phỏm');
    expect(game.players[0]!.name).toBe('An');
  });

  it('mỗi người chơi có mã riêng', () => {
    const game = createGame(input(), 1);

    expect(new Set(game.players.map((p) => p.id)).size).toBe(game.players.length);
  });
});

describe('validateNewGame', () => {
  it('form đầy đủ thì không có lỗi', () => {
    expect(validateNewGame(input())).toEqual([]);
  });

  it('thiếu tên ván: báo lỗi ở ô tên', () => {
    const issues = validateNewGame(input({ name: '   ' }));

    expect(issues).toHaveLength(1);
    expect(issues[0]).toMatchObject({ field: 'name' });
  });

  it('chỉ một người chơi: chặn', () => {
    const issues = validateNewGame(input({ players: [{ name: 'An', initialScore: 0 }] }));

    expect(issues.some((i) => i.field === 'players')).toBe(true);
  });

  it('dòng người chơi để trống không được tính là một người', () => {
    const issues = validateNewGame(
      input({
        players: [
          { name: 'An', initialScore: 0 },
          { name: '', initialScore: 0 },
        ],
      }),
    );

    expect(issues.some((i) => i.field === 'players')).toBe(true);
    expect(issues.some((i) => i.field === 'player' && i.index === 1)).toBe(true);
  });

  it('trùng tên: báo ở dòng thứ hai, không phải dòng đầu', () => {
    const issues = validateNewGame(
      input({
        players: [
          { name: 'An', initialScore: 0 },
          { name: 'Bình', initialScore: 0 },
          { name: 'an', initialScore: 0 },
        ],
      }),
    );

    const duplicate = issues.find((i) => i.message.includes('Đã có người tên'));
    expect(duplicate?.index).toBe(2);
  });

  it('tên khác dấu là hai người khác nhau', () => {
    const issues = validateNewGame(
      input({
        players: [
          { name: 'An', initialScore: 0 },
          { name: 'Ân', initialScore: 0 },
        ],
      }),
    );

    expect(issues).toEqual([]);
  });

  it('điểm khởi đầu có phần thập phân: chặn', () => {
    const issues = validateNewGame(
      input({
        players: [
          { name: 'An', initialScore: 10.5 },
          { name: 'Bình', initialScore: 0 },
        ],
      }),
    );

    expect(issues.some((i) => i.field === 'player' && i.index === 0)).toBe(true);
  });

  it('mệnh giá 0 hoặc âm: chặn, và chỉ cách bỏ quy đổi tiền', () => {
    expect(validateNewGame(input({ moneyPerPoint: 0 })).some((i) => i.field === 'moneyPerPoint')).toBe(
      true,
    );
    expect(
      validateNewGame(input({ moneyPerPoint: -5 })).find((i) => i.field === 'moneyPerPoint')?.message,
    ).toMatch(/để trống/u);
  });

  it('không quy đổi tiền là hợp lệ', () => {
    expect(validateNewGame(input({ moneyPerPoint: null }))).toEqual([]);
  });

  it('báo mọi lỗi cùng lúc thay vì dừng ở lỗi đầu', () => {
    const issues = validateNewGame(input({ name: '', players: [{ name: '', initialScore: 0 }] }));

    expect(issues.length).toBeGreaterThan(2);
  });
});

describe('renameGame', () => {
  it('đổi tên và cập nhật thời điểm sửa', () => {
    const game = createGame(input(), 1000);

    const renamed = renameGame(game, '  Phỏm cuối tuần ', 5000);

    expect(renamed.name).toBe('Phỏm cuối tuần');
    expect(renamed.updatedAt).toBe(5000);
    expect(game.name).toBe('Tiến lên tối thứ 6'); // không sửa ván gốc
  });
});

describe('emptyDraftFor', () => {
  it('mở sẵn một ô trống cho mỗi người tham gia vòng đó', () => {
    const game = buildGame({ players: [['An', 0], ['Bình', 0], ['Chi', 0, 2]] });

    const draft = emptyDraftFor(game, 0);

    expect(Object.keys(draft.entries).sort()).toEqual([playerId('An'), playerId('Bình')].sort());
    expect(Object.values(draft.entries)).toEqual([null, null]);
  });

  it('người vào giữa ván có ô từ vòng họ tham gia', () => {
    const game = buildGame({ players: [['An', 0], ['Bình', 0], ['Chi', 0, 2]] });

    expect(Object.keys(emptyDraftFor(game, 2))).toHaveLength(0 + 3);
  });
});

describe('draftFromRound', () => {
  it('nạp lại điểm đã lưu, và để trống ô của người không được ghi điểm', () => {
    const game = buildGame({
      players: [['An', 0], ['Bình', 0], ['Chi', 0]],
      rounds: [{ An: -20, Bình: 20 }],
    });

    const draft = draftFromRound(game, game.rounds[0]!);

    expect(draft.entries[playerId('An')]).toBe(-20);
    expect(draft.entries[playerId('Bình')]).toBe(20);
    expect(draft.entries[playerId('Chi')]).toBeNull();
    expect(draft.index).toBe(0);
  });
});

describe('upsertRound', () => {
  const base = buildGame({ players: [['An', 0], ['Bình', 0]] });

  it('thêm vòng mới vào cuối', () => {
    const next = upsertRound(
      base,
      { index: 0, entries: { [playerId('An')]: -30, [playerId('Bình')]: 30 }, note: '' },
      5000,
    );

    expect(next.rounds).toHaveLength(1);
    expect(next.rounds[0]!.index).toBe(0);
    expect(next.rounds[0]!.createdAt).toBe(5000);
    expect(next.updatedAt).toBe(5000);
    expect(base.rounds).toHaveLength(0); // không sửa ván gốc
  });

  it('bỏ ô để trống, giữ số 0', () => {
    const game = buildGame({ players: [['An', 0], ['Bình', 0], ['Chi', 0]] });

    const next = upsertRound(
      game,
      {
        index: 0,
        entries: { [playerId('An')]: -30, [playerId('Bình')]: 30, [playerId('Chi')]: null },
        note: '',
      },
      1,
    );

    expect(playerId('Chi') in next.rounds[0]!.entries).toBe(false);

    const withZero = upsertRound(
      game,
      {
        index: 0,
        entries: { [playerId('An')]: -30, [playerId('Bình')]: 30, [playerId('Chi')]: 0 },
        note: '',
      },
      1,
    );

    expect(withZero.rounds[0]!.entries[playerId('Chi')]).toBe(0);
  });

  it('sửa vòng đã có: giữ nguyên mã vòng và thời điểm tạo', () => {
    const game = buildGame({
      players: [['An', 0], ['Bình', 0]],
      rounds: [{ An: -10, Bình: 10 }, { An: -20, Bình: 20 }],
    });
    const original = game.rounds[0]!;

    const next = upsertRound(
      game,
      { index: 0, entries: { [playerId('An')]: -50, [playerId('Bình')]: 50 }, note: 'sửa lại' },
      9000,
    );

    expect(next.rounds).toHaveLength(2);
    expect(next.rounds[0]!.id).toBe(original.id);
    expect(next.rounds[0]!.createdAt).toBe(original.createdAt);
    expect(next.rounds[0]!.entries[playerId('An')]).toBe(-50);
    expect(next.rounds[0]!.note).toBe('sửa lại');
    // Vòng sau không bị ảnh hưởng.
    expect(next.rounds[1]!.entries[playerId('An')]).toBe(-20);
  });
});

describe('removeRound', () => {
  it('xoá vòng và đánh lại số các vòng còn lại', () => {
    const game = buildGame({
      players: [['An', 0], ['Bình', 0]],
      rounds: [{ An: 1, Bình: -1 }, { An: 2, Bình: -2 }, { An: 3, Bình: -3 }],
    });

    const next = removeRound(game, game.rounds[1]!.id, 9000);

    expect(next.rounds.map((r) => r.index)).toEqual([0, 1]);
    expect(next.rounds.map((r) => r.entries[playerId('An')])).toEqual([1, 3]);
    expect(next.updatedAt).toBe(9000);
    expect(game.rounds).toHaveLength(3); // không sửa ván gốc
  });

  it('tổng điểm được tính lại, không còn phần của vòng đã xoá', () => {
    const game = buildGame({
      players: [['An', 0], ['Bình', 0]],
      rounds: [{ An: -10, Bình: 10 }, { An: -20, Bình: 20 }],
    });

    const next = removeRound(game, game.rounds[1]!.id, 1);

    expect(standingOf(computeStandings(next), 'An').total).toBe(-10);
  });

  it('mốc "vào từ vòng N" tụt theo khi xoá một vòng trước đó', () => {
    // Chi vào từ vòng index 2. Xoá vòng index 0 thì mốc của Chi phải thành 1.
    const game = buildGame({
      players: [['An', 0], ['Bình', 0], ['Chi', 0, 2]],
      rounds: [{ An: -10, Bình: 10 }, { An: -10, Bình: 10 }, { An: -10, Bình: 5, Chi: 5 }],
    });

    const next = removeRound(game, game.rounds[0]!.id, 1);

    const chi = next.players.find((p) => p.name === 'Chi')!;
    expect(chi.joinedAtRound).toBe(1);
    // Vòng của Chi giờ là index 1, và vẫn hợp lệ.
    const chiRound = next.rounds[1]!;
    expect(chiRound.entries[playerId('Chi')]).toBe(5);
    expect(isRoundValid(next, { index: 1, entries: chiRound.entries, note: '' })).toBe(true);
  });

  it('mốc "vào từ vòng N" không đổi khi xoá một vòng sau đó', () => {
    const game = buildGame({
      players: [['An', 0], ['Bình', 0], ['Chi', 0, 1]],
      rounds: [{ An: -10, Bình: 10 }, { An: -5, Bình: 10, Chi: -5 }, { An: -10, Bình: 5, Chi: 5 }],
    });

    const next = removeRound(game, game.rounds[2]!.id, 1);

    expect(next.players.find((p) => p.name === 'Chi')!.joinedAtRound).toBe(1);
  });

  it('mốc "rời sau vòng N" tụt theo khi xoá chính vòng đó', () => {
    const game = buildGame({
      players: [['An', 0], ['Bình', 0], ['Chi', 0, 0, 1]], // Chi chơi vòng 0 và 1
      rounds: [{ An: -10, Bình: 5, Chi: 5 }, { An: -10, Bình: 5, Chi: 5 }, { An: -10, Bình: 10 }],
    });

    const next = removeRound(game, game.rounds[1]!.id, 1);

    expect(next.players.find((p) => p.name === 'Chi')!.leftAfterRound).toBe(0);
  });

  it('xoá đúng vòng duy nhất của một người: họ còn trong ván nhưng không còn vòng nào', () => {
    const game = buildGame({
      players: [['An', 0], ['Bình', 0], ['Chi', 50, 0, 0]], // Chi chỉ chơi vòng 0
      rounds: [{ An: -10, Bình: 5, Chi: 5 }, { An: -10, Bình: 10 }],
    });

    const next = removeRound(game, game.rounds[0]!.id, 1);

    const chi = next.players.find((p) => p.name === 'Chi')!;
    expect(chi.leftAfterRound).toBe(-1);
    expect(participantsOf(next, 0).map((p) => p.name)).not.toContain('Chi');
    // Vẫn còn trong bảng với đúng điểm khởi đầu.
    expect(standingOf(computeStandings(next), 'Chi').total).toBe(50);
  });

  it('mã vòng không tồn tại: trả về ván y như cũ', () => {
    const game = buildGame({ players: [['An', 0], ['Bình', 0]], rounds: [{ An: -1, Bình: 1 }] });

    expect(removeRound(game, 'không-có', 1)).toBe(game);
  });

  it('xoá rồi thêm lại cùng dữ liệu thì trạng thái quay về như trước', () => {
    const game = buildGame({
      players: [['An', 0], ['Bình', 0]],
      rounds: [{ An: -10, Bình: 10 }, { An: -20, Bình: 20 }],
    });
    const before = computeStandings(game).map((s) => s.total);
    const lastEntries = game.rounds[1]!.entries;

    const afterRemove = removeRound(game, game.rounds[1]!.id, 1);
    const afterReadd = upsertRound(afterRemove, { index: 1, entries: lastEntries, note: '' }, 2);

    expect(computeStandings(afterReadd).map((s) => s.total)).toEqual(before);
    expect(afterReadd.rounds.map((r) => r.index)).toEqual([0, 1]);
  });
});

describe('addPlayer — thêm người giữa ván', () => {
  it('người mới tham gia từ vòng sắp nhập, không ảnh hưởng vòng cũ', () => {
    const game = buildGame({
      players: [['An', 0], ['Bình', 0]],
      zeroSum: true,
      rounds: [{ An: -10, Bình: 10 }, { An: -20, Bình: 20 }, { An: -30, Bình: 30 }],
    });

    const next = addPlayer(game, { name: 'Chi', initialScore: 200 }, 9000);

    const chi = next.players.find((p) => p.name === 'Chi')!;
    expect(chi.joinedAtRound).toBe(3);
    expect(next.updatedAt).toBe(9000);
    // Chi chưa có điểm vòng nào, tổng đúng bằng điểm khởi đầu.
    expect(standingNamed(computeStandings(next), 'Chi')).toMatchObject({
      total: 200,
      roundsPlayed: 0,
    });
  });

  it('các vòng cũ vẫn hợp lệ sau khi thêm người mới', () => {
    const game = buildGame({
      players: [['An', 0], ['Bình', 0]],
      zeroSum: true,
      rounds: [{ An: -10, Bình: 10 }],
    });

    const next = addPlayer(game, { name: 'Chi', initialScore: 0 }, 1);

    const round = next.rounds[0]!;
    expect(isRoundValid(next, { index: 0, entries: round.entries, note: '' })).toBe(true);
    expect(participantsOf(next, 0).map((p) => p.name)).toEqual(['An', 'Bình']);
  });

  it('người mới xuất hiện ở vòng kế tiếp, và zero-sum tính trên cả 3 người', () => {
    const game = buildGame({
      players: [['An', 0], ['Bình', 0]],
      zeroSum: true,
      rounds: [{ An: -10, Bình: 10 }],
    });
    const next = addPlayer(game, { name: 'Chi', initialScore: 0 }, 1);

    expect(participantsOf(next, 1).map((p) => p.name)).toEqual(['An', 'Bình', 'Chi']);

    const balanced = {
      index: 1,
      entries: {
        [playerId('An')]: -20,
        [playerId('Bình')]: 10,
        [next.players[2]!.id]: 10,
      },
      note: '',
    };
    expect(isRoundValid(next, balanced)).toBe(true);
  });
});

describe('markPlayerLeft / rejoinPlayer', () => {
  const game = buildGame({
    players: [['An', 0], ['Bình', 0], ['Chi', 0]],
    rounds: [{ An: -10, Bình: 5, Chi: 5 }, { An: -10, Bình: 5, Chi: 5 }],
  });

  it('người rời ván không còn trong vòng kế tiếp nhưng giữ nguyên tổng', () => {
    const next = markPlayerLeft(game, playerId('Chi'), 9000);

    expect(next.players.find((p) => p.name === 'Chi')!.leftAfterRound).toBe(1);
    expect(participantsOf(next, 2).map((p) => p.name)).toEqual(['An', 'Bình']);
    expect(standingOf(computeStandings(next), 'Chi').total).toBe(10);
  });

  it('vẫn sửa được những vòng người đó đã chơi', () => {
    const next = markPlayerLeft(game, playerId('Chi'), 1);

    expect(participantsOf(next, 1).map((p) => p.name)).toContain('Chi');
    expect(isRoundValid(next, { index: 1, entries: next.rounds[1]!.entries, note: '' })).toBe(true);
  });

  it('ván chưa có vòng nào: người rời ngay thì không chơi vòng nào cả', () => {
    const fresh = buildGame({ players: [['An', 0], ['Bình', 0]] });

    const next = markPlayerLeft(fresh, playerId('Bình'), 1);

    expect(next.players[1]!.leftAfterRound).toBe(-1);
    expect(participantsOf(next, 0).map((p) => p.name)).toEqual(['An']);
  });

  it('hoàn tác được việc cho rời ván', () => {
    const left = markPlayerLeft(game, playerId('Chi'), 1);

    const back = rejoinPlayer(left, playerId('Chi'), 2);

    expect(back.players.find((p) => p.name === 'Chi')!.leftAfterRound).toBeNull();
    expect(participantsOf(back, 2).map((p) => p.name)).toContain('Chi');
  });
});

describe('validateNewPlayer', () => {
  const game = buildGame({ players: [['An', 0], ['Bình', 0]] });

  it('tên mới hợp lệ', () => {
    expect(validateNewPlayer(game, { name: 'Chi', initialScore: 0 })).toBeNull();
  });

  it('tên trống: chặn', () => {
    expect(validateNewPlayer(game, { name: '  ', initialScore: 0 })).toMatch(/nhập tên/u);
  });

  it('trùng tên người đã có (không phân biệt hoa/thường): chặn', () => {
    expect(validateNewPlayer(game, { name: 'an', initialScore: 0 })).toMatch(/Đã có người tên/u);
  });

  it('điểm khởi đầu thập phân: chặn', () => {
    expect(validateNewPlayer(game, { name: 'Chi', initialScore: 1.5 })).toMatch(/số nguyên/u);
  });
});

describe('bước tăng/giảm điểm', () => {
  it('không chọn thì dùng bước mặc định 1', () => {
    expect(createGame(input(), 1).pointStep).toBe(DEFAULT_POINT_STEP);
    expect(DEFAULT_POINT_STEP).toBe(1);
  });

  it('bước đã chọn được lưu vào ván', () => {
    expect(createGame(input({ pointStep: 10 }), 1).pointStep).toBe(10);
  });

  it('mọi lựa chọn trên giao diện đều hợp lệ', () => {
    for (const option of POINT_STEP_OPTIONS) {
      expect(validateNewGame(input({ pointStep: option }))).toEqual([]);
    }
  });

  it('bước 0, âm, hoặc thập phân: chặn', () => {
    for (const bad of [0, -5, 2.5]) {
      expect(
        validateNewGame(input({ pointStep: bad })).some((i) => i.field === 'pointStep'),
      ).toBe(true);
    }
  });
});

describe('cách xếp hạng', () => {
  it('không chọn thì mặc định điểm cao xếp trước', () => {
    expect(createGame(input(), 1).scoreOrder).toBe(DEFAULT_SCORE_ORDER);
    expect(DEFAULT_SCORE_ORDER).toBe('high-to-low');
  });

  it('lưu lựa chọn điểm thấp xếp trước vào ván', () => {
    expect(createGame(input({ scoreOrder: 'low-to-high' }), 1).scoreOrder).toBe('low-to-high');
  });
});
