/**
 * Store danh sách ván.
 *
 * Điều đáng kiểm nhất ở đây là *đường ghi duy nhất*: sau khi lưu một ván, danh
 * sách trong bộ nhớ và dữ liệu trên đĩa phải nói cùng một điều.
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { useGamesStore } from '../../src/stores/gamesStore';
import { useAuthStore } from '../../src/stores/authStore';
import { deleteAllGames, getGame, listGames } from '../../src/infra/gameRepo';

const sample = {
  name: 'Ván mẫu',
  zeroSum: true,
  moneyPerPoint: 1000,
  players: [
    { name: 'An', initialScore: 0 },
    { name: 'Bình', initialScore: 0 },
  ],
};

beforeEach(async () => {
  setActivePinia(createPinia());
  await deleteAllGames();
});

describe('create', () => {
  it('ván mới được lưu xuống đĩa và xuất hiện ngay trong danh sách', async () => {
    const games = useGamesStore();

    const created = await games.create(sample);

    expect(created).not.toBeNull();
    expect(games.games.map((g) => g.id)).toEqual([created!.id]);
    expect(await getGame(created!.id)).toEqual(created);
  });

  it('gắn ván vào tài khoản đang dùng', async () => {
    const auth = useAuthStore();
    auth.adoptIdentity({ email: 'an@gmail.com', name: 'An' });
    const games = useGamesStore();

    const created = await games.create(sample);

    expect(created!.ownerKey).toBe('an@gmail.com');
    expect((await listGames('guest')).games).toHaveLength(0);
  });

  it('form không hợp lệ: không lưu gì và nêu lý do', async () => {
    const games = useGamesStore();

    const created = await games.create({ ...sample, players: [{ name: 'An', initialScore: 0 }] });

    expect(created).toBeNull();
    expect(games.error).toContain('ít nhất 2 người chơi');
    expect((await listGames('guest')).games).toHaveLength(0);
  });
});

describe('load', () => {
  it('chỉ nạp ván của tài khoản đang dùng', async () => {
    const auth = useAuthStore();
    const games = useGamesStore();
    await games.create({ ...sample, name: 'Của khách' });

    auth.adoptIdentity({ email: 'an@gmail.com' });
    games.reset();
    await games.load();

    expect(games.games).toHaveLength(0);

    auth.signOut();
    await games.load();

    expect(games.games.map((g) => g.name)).toEqual(['Của khách']);
  });

  it('tách ván đang chơi khỏi ván đã xong', async () => {
    const games = useGamesStore();
    const active = await games.create({ ...sample, name: 'Đang chơi' });
    const done = await games.create({ ...sample, name: 'Đã xong' });
    await games.save({ ...done!, status: 'finished' });

    await games.load();

    expect(games.activeGames.map((g) => g.name)).toEqual(['Đang chơi']);
    expect(games.finishedGames.map((g) => g.name)).toEqual(['Đã xong']);
    expect(active!.status).toBe('active');
  });
});

describe('save', () => {
  it('thay bản ghi cũ trong danh sách, không thêm bản thứ hai', async () => {
    const games = useGamesStore();
    const created = await games.create(sample);

    await games.save({ ...created!, name: 'Tên mới', updatedAt: created!.updatedAt + 1 });

    expect(games.games).toHaveLength(1);
    expect(games.games[0]!.name).toBe('Tên mới');
  });

  it('ván không hợp lệ: từ chối lưu và giữ nguyên danh sách', async () => {
    const games = useGamesStore();
    const created = await games.create(sample);

    const saved = await games.save({ ...created!, name: '' });

    expect(saved).toBeNull();
    expect(games.error).toBeTruthy();
    expect(games.games[0]!.name).toBe('Ván mẫu');
  });
});

describe('remove', () => {
  it('xoá khỏi cả đĩa và danh sách', async () => {
    const games = useGamesStore();
    const created = await games.create(sample);

    expect(await games.remove(created!.id)).toBe(true);

    expect(games.games).toHaveLength(0);
    expect(await getGame(created!.id)).toBeNull();
  });
});

describe('fetchGame', () => {
  it('đọc được ván chưa có trong danh sách (mở trực tiếp đường dẫn sâu)', async () => {
    const games = useGamesStore();
    const created = await games.create(sample);
    games.reset();

    const found = await games.fetchGame(created!.id);

    expect(found?.id).toBe(created!.id);
  });

  it('mã không tồn tại thì trả null', async () => {
    const games = useGamesStore();

    expect(await games.fetchGame('không-có')).toBeNull();
  });
});
