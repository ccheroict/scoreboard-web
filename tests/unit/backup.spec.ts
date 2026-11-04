/**
 * Xuất và nhập dữ liệu.
 *
 * Vì không có server, file xuất là bản sao lưu duy nhất. Hai tính chất phải
 * đúng: xuất rồi nhập lại phải khôi phục nguyên trạng, và một file hỏng không
 * được làm mất dữ liệu đang có.
 */

import { describe, it, expect, beforeEach } from 'vitest';
import {
  backupFilename,
  buildBackup,
  exportAllGames,
  importBackup,
  parseBackup,
  serializeBackup,
} from '../../src/infra/backup';
import { deleteAllGames, getGame, listAllGames, listGames, saveGame } from '../../src/infra/gameRepo';
import { db } from '../../src/infra/db';
import { GameDataError, SCHEMA_VERSION } from '../../src/domain/schema';
import { computeStandings } from '../../src/domain/scoring';
import { buildGame, standingOf } from './helpers/gameBuilder';

function sampleGame(overrides: { id?: string; name?: string; ownerKey?: string } = {}) {
  const game = buildGame({
    id: overrides.id,
    players: [['An', 100], ['Bình', 0]],
    rounds: [{ An: -30, Bình: 30 }, { An: 0, Bình: 0 }],
    moneyPerPoint: 1000,
    zeroSum: true,
    ownerKey: overrides.ownerKey ?? 'guest',
  });
  return { ...game, name: overrides.name ?? game.name };
}

beforeEach(async () => {
  await deleteAllGames();
});

describe('vòng xuất → nhập', () => {
  it('khôi phục nguyên trạng sau khi mất hết dữ liệu', async () => {
    const game = await saveGame(sampleGame({ name: 'Tiến lên tối thứ 6' }));
    const before = computeStandings(game);

    const exported = await exportAllGames(1_700_000_000_000);
    expect(exported.gameCount).toBe(1);
    expect(exported.broken).toBe(0);

    // Mô phỏng xoá dữ liệu trình duyệt / đổi điện thoại.
    await deleteAllGames();
    expect((await listAllGames()).games).toHaveLength(0);

    const result = await importBackup(exported.text, { mode: 'keep-both', ownerKey: 'guest' });

    expect(result).toEqual({ added: 1, overwritten: 0, duplicated: 0 });
    const restored = (await getGame(game.id))!;
    expect(restored.name).toBe('Tiến lên tối thứ 6');
    expect(restored.players.map((p) => [p.name, p.initialScore])).toEqual([
      ['An', 100],
      ['Bình', 0],
    ]);
    expect(computeStandings(restored)).toEqual(before);
  });

  it('giữ đúng phân biệt "không chơi vòng này" và "được 0 điểm"', async () => {
    const game = await saveGame(
      buildGame({
        players: [['An', 0], ['Bình', 0], ['Chi', 0, 1]],
        rounds: [{ An: -10, Bình: 10 }, { An: 0, Bình: 5, Chi: -5 }],
      }),
    );
    const exported = await exportAllGames();
    await deleteAllGames();

    await importBackup(exported.text, { mode: 'keep-both', ownerKey: 'guest' });

    const restored = (await getGame(game.id))!;
    expect(Object.keys(restored.rounds[0]!.entries)).toHaveLength(2);
    expect(standingOf(computeStandings(restored), 'An').delta).toBe(-10);
  });

  it('xuất cả ván của mọi tài khoản trên máy', async () => {
    await saveGame(sampleGame({ id: 'g:1', name: 'Của khách', ownerKey: 'guest' }));
    await saveGame(sampleGame({ id: 'g:2', name: 'Của An', ownerKey: 'an@gmail.com' }));

    const exported = await exportAllGames();

    expect(exported.gameCount).toBe(2);
  });

  it('nhập vào vùng dữ liệu đang dùng, để khôi phục trên máy mới là thấy ngay', async () => {
    await saveGame(sampleGame({ ownerKey: 'an@gmail.com' }));
    const exported = await exportAllGames();
    await deleteAllGames();

    await importBackup(exported.text, { mode: 'keep-both', ownerKey: 'guest' });

    expect((await listGames('guest')).games).toHaveLength(1);
    expect((await listGames('an@gmail.com')).games).toHaveLength(0);
  });
});

describe('ván trùng mã', () => {
  it('chế độ "giữ cả hai": thêm bản mới với mã khác, bản cũ còn nguyên', async () => {
    const game = await saveGame(sampleGame({ name: 'Ván gốc' }));
    const exported = await exportAllGames();
    await saveGame({ ...game, name: 'Ván gốc đã sửa', updatedAt: game.updatedAt + 1 });

    const result = await importBackup(exported.text, { mode: 'keep-both', ownerKey: 'guest' });

    expect(result.duplicated).toBe(1);
    const all = (await listAllGames()).games;
    expect(all).toHaveLength(2);
    expect((await getGame(game.id))!.name).toBe('Ván gốc đã sửa');
    expect(all.some((g) => g.name.includes('(bản nhập)'))).toBe(true);
  });

  it('chế độ "ghi đè": bản trong file thay bản đang có', async () => {
    const game = await saveGame(sampleGame({ name: 'Ván gốc' }));
    const exported = await exportAllGames();
    await saveGame({ ...game, name: 'Ván gốc đã sửa', updatedAt: game.updatedAt + 1 });

    const result = await importBackup(exported.text, { mode: 'overwrite', ownerKey: 'guest' });

    expect(result.overwritten).toBe(1);
    expect((await listAllGames()).games).toHaveLength(1);
    expect((await getGame(game.id))!.name).toBe('Ván gốc');
  });
});

describe('file không dùng được', () => {
  it('không phải JSON: báo lỗi tiếng Việt, không mất dữ liệu đang có', async () => {
    await saveGame(sampleGame({ name: 'Ván đang có' }));

    await expect(
      importBackup('đây không phải json', { mode: 'keep-both', ownerKey: 'guest' }),
    ).rejects.toThrow(/JSON hợp lệ/u);

    expect((await listAllGames()).games.map((g) => g.name)).toEqual(['Ván đang có']);
  });

  it('JSON của app khác: nói rõ là file sai, không cố đọc', async () => {
    await expect(
      importBackup('{"foo":1}', { mode: 'keep-both', ownerKey: 'guest' }),
    ).rejects.toThrow(/không phải bản xuất/u);
  });

  it('file của phiên bản app mới hơn: bảo người dùng cập nhật', async () => {
    const text = JSON.stringify({
      app: 'scoreboard-web',
      schemaVersion: SCHEMA_VERSION + 1,
      exportedAt: 1,
      games: [],
    });

    expect(() => parseBackup(text)).toThrow(/cập nhật app/u);
  });

  it('một ván trong file bị hỏng: từ chối cả file, không nhập nửa vời', async () => {
    const good = sampleGame({ id: 'g:tot', name: 'Ván tốt' });
    const text = serializeBackup(
      buildBackup([good, { ...sampleGame({ id: 'g:hong' }), name: '' }], 1),
    );

    await expect(
      importBackup(text, { mode: 'keep-both', ownerKey: 'guest' }),
    ).rejects.toThrow(GameDataError);

    expect((await listAllGames()).games).toHaveLength(0);
  });

  it('file rỗng hợp lệ: không nhập gì và không báo lỗi', async () => {
    const text = serializeBackup(buildBackup([], 1));

    expect(await importBackup(text, { mode: 'keep-both', ownerKey: 'guest' })).toEqual({
      added: 0,
      overwritten: 0,
      duplicated: 0,
    });
  });
});

describe('bản ghi hỏng trong máy', () => {
  it('không chặn việc xuất, nhưng được đếm ra để người dùng biết', async () => {
    await saveGame(sampleGame({ id: 'g:tot', name: 'Ván tốt' }));
    await db.games.put({
      ...sampleGame({ id: 'g:hong', name: 'Ván hỏng' }),
      rounds: 'hỏng',
    } as never);

    const exported = await exportAllGames();

    expect(exported.gameCount).toBe(1);
    expect(exported.broken).toBe(1);
  });
});

describe('tên file', () => {
  it('có ngày để nhiều bản xuất không ghi đè nhau', () => {
    expect(backupFilename(new Date('2026-10-31T10:00:00').getTime())).toBe('so-diem-2026-10-31.json');
  });
});
