/**
 * Tầng lưu trữ.
 *
 * Chạy trên `fake-indexeddb`, tức là cùng một API IndexedDB như trên trình
 * duyệt, nên đây là test thật của Dexie chứ không phải test của một bản mock.
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { db } from '../../src/infra/db';
import {
  countGames,
  deleteAllGames,
  deleteGame,
  getGame,
  listAllGames,
  listGames,
  reassignOwner,
  saveGame,
} from '../../src/infra/gameRepo';
import { GameDataError } from '../../src/domain/schema';
import { createGame } from '../../src/domain/gameOps';
import { buildGame, playerId } from './helpers/gameBuilder';

function sampleGame(overrides: { name?: string; ownerKey?: string } = {}) {
  return createGame(
    {
      name: overrides.name ?? 'Ván mẫu',
      ownerKey: overrides.ownerKey ?? 'guest',
      zeroSum: true,
      moneyPerPoint: 1000,
      players: [
        { name: 'An', initialScore: 0 },
        { name: 'Bình', initialScore: 0 },
      ],
    },
    1_700_000_000_000,
  );
}

beforeEach(async () => {
  await deleteAllGames();
});

describe('vòng đọc–ghi cơ bản', () => {
  it('lưu rồi đọc lại được nguyên vẹn', async () => {
    const game = sampleGame();

    await saveGame(game);

    expect(await getGame(game.id)).toEqual(game);
  });

  it('ván không tồn tại thì trả null, không ném lỗi', async () => {
    expect(await getGame('không-có-mã-này')).toBeNull();
  });

  it('lưu lại cùng mã là ghi đè, không tạo bản thứ hai', async () => {
    const game = sampleGame();
    await saveGame(game);

    await saveGame({ ...game, name: 'Tên mới', updatedAt: game.updatedAt + 1000 });

    expect(await countGames('guest')).toBe(1);
    expect((await getGame(game.id))?.name).toBe('Tên mới');
  });

  it('xoá được ván', async () => {
    const game = sampleGame();
    await saveGame(game);

    await deleteGame(game.id);

    expect(await getGame(game.id)).toBeNull();
  });

  it('giữ nguyên điểm âm và điểm 0 qua một vòng lưu–đọc', async () => {
    const game = buildGame({
      players: [['An', -50], ['Bình', 0]],
      rounds: [{ An: -30, Bình: 30 }, { An: 0, Bình: 0 }],
    });

    await saveGame(game);
    const loaded = await getGame(game.id);

    expect(loaded?.players[0]!.initialScore).toBe(-50);
    expect(loaded?.rounds[0]!.entries[playerId('An')]).toBe(-30);
    expect(loaded?.rounds[1]!.entries[playerId('An')]).toBe(0);
  });

  it('người không tham gia một vòng thì vòng đó không có khoá của họ', async () => {
    const game = buildGame({
      players: [['An', 0], ['Bình', 0], ['Chi', 0, 1]],
      rounds: [{ An: -10, Bình: 10 }, { An: -10, Bình: 5, Chi: 5 }],
    });

    await saveGame(game);
    const loaded = await getGame(game.id);

    expect(playerId('Chi') in loaded!.rounds[0]!.entries).toBe(false);
    expect(loaded!.rounds[1]!.entries[playerId('Chi')]).toBe(5);
  });
});

describe('phân vùng theo tài khoản', () => {
  it('hai tài khoản không thấy ván của nhau', async () => {
    await saveGame(sampleGame({ name: 'Ván của khách', ownerKey: 'guest' }));
    await saveGame(sampleGame({ name: 'Ván của An', ownerKey: 'an@gmail.com' }));

    expect((await listGames('guest')).games.map((g) => g.name)).toEqual(['Ván của khách']);
    expect((await listGames('an@gmail.com')).games.map((g) => g.name)).toEqual(['Ván của An']);
  });

  it('listAllGames thấy hết, bất kể tài khoản', async () => {
    await saveGame(sampleGame({ ownerKey: 'guest' }));
    await saveGame(sampleGame({ ownerKey: 'an@gmail.com' }));

    expect((await listAllGames()).games).toHaveLength(2);
  });

  it('chuyển ván của khách sang tài khoản vừa đăng nhập', async () => {
    await saveGame(sampleGame({ name: 'Ván 1', ownerKey: 'guest' }));
    await saveGame(sampleGame({ name: 'Ván 2', ownerKey: 'guest' }));

    const moved = await reassignOwner('guest', 'an@gmail.com');

    expect(moved).toBe(2);
    expect((await listGames('guest')).games).toHaveLength(0);
    expect((await listGames('an@gmail.com')).games).toHaveLength(2);
  });

  it('chuyển sang chính nó thì không làm gì', async () => {
    await saveGame(sampleGame({ ownerKey: 'guest' }));

    expect(await reassignOwner('guest', 'guest')).toBe(0);
  });
});

describe('thứ tự danh sách', () => {
  it('ván sửa gần nhất đứng đầu', async () => {
    const older = { ...sampleGame({ name: 'Cũ' }), updatedAt: 1_700_000_000_000 };
    const newer = { ...sampleGame({ name: 'Mới' }), updatedAt: 1_700_000_900_000 };
    await saveGame(older);
    await saveGame(newer);

    expect((await listGames('guest')).games.map((g) => g.name)).toEqual(['Mới', 'Cũ']);
  });
});

describe('dữ liệu hỏng', () => {
  it('không cho lưu ván không hợp lệ', async () => {
    const broken = { ...sampleGame(), name: '' };

    await expect(saveGame(broken)).rejects.toThrow(GameDataError);
    expect(await countGames('guest')).toBe(0);
  });

  it('một bản ghi hỏng không làm sập cả danh sách', async () => {
    await saveGame(sampleGame({ name: 'Ván tốt' }));
    // Ghi thẳng xuống Dexie để mô phỏng bản ghi đã hỏng từ trước, bỏ qua lớp kiểm.
    await db.games.put({ ...sampleGame({ name: 'Ván hỏng' }), players: 'không phải mảng' } as never);

    const result = await listGames('guest');

    expect(result.games.map((g) => g.name)).toEqual(['Ván tốt']);
    expect(result.broken).toHaveLength(1);
    expect(result.broken[0]!.reason).toMatch(/players/u);
  });

  it('mở trực tiếp một ván hỏng thì báo lỗi tiếng Việt', async () => {
    const game = sampleGame();
    await db.games.put({ ...game, rounds: 'hỏng' } as never);

    await expect(getGame(game.id)).rejects.toThrow(GameDataError);
    await expect(getGame(game.id)).rejects.toThrow(/không hợp lệ/u);
  });

  it('chuẩn hoá bản ghi lúc lưu: số vòng bị hở được đánh lại', async () => {
    const game = buildGame({
      players: [['An', 0], ['Bình', 0]],
      rounds: [{ An: 1, Bình: -1 }, { An: 2, Bình: -2 }, { An: 3, Bình: -3 }],
    });
    game.rounds.splice(1, 1);

    const saved = await saveGame(game);

    expect(saved.rounds.map((r) => r.index)).toEqual([0, 1]);
    expect((await getGame(game.id))!.rounds.map((r) => r.index)).toEqual([0, 1]);
  });
});
