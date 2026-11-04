/**
 * Đăng nhập tuỳ chọn và phân vùng dữ liệu theo tài khoản.
 *
 * Hai điều quan trọng nhất, cũng là hai chỗ dễ làm người dùng mất dữ liệu:
 * - Đăng nhập không được âm thầm làm biến mất những ván đã tạo ở chế độ khách.
 * - Đăng xuất không được xoá gì.
 */

import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { createMemoryHistory, createRouter } from 'vue-router';
import { GUEST_OWNER_KEY, useAuthStore } from '../../src/stores/authStore';
import { useGamesStore } from '../../src/stores/gamesStore';
import { onboardingGuard, routes } from '../../src/router';
import { deleteAllGames, listGames } from '../../src/infra/gameRepo';
import { readIdentityFromIdToken, GoogleSignInError } from '../../src/infra/googleAuth';
import { readPref } from '../../src/infra/localPrefs';
import { waitFor } from './helpers/mountView';

const AN = { email: 'an@gmail.com', name: 'Nguyễn An', picture: 'https://example.com/an.jpg' };

const sampleGame = {
  name: 'Ván mẫu',
  zeroSum: true,
  moneyPerPoint: null,
  players: [
    { name: 'An', initialScore: 0 },
    { name: 'Bình', initialScore: 0 },
  ],
};

beforeEach(async () => {
  setActivePinia(createPinia());
  await deleteAllGames();
});

describe('đọc danh tính từ ID token', () => {
  /**
   * Dựng một ID token giả: chỉ phần payload là thật, chữ ký bỏ qua.
   *
   * Mã hoá bằng API của trình duyệt (`TextEncoder` + `btoa`) chứ không dùng
   * `Buffer`, để test chạy trong đúng môi trường mà mã nguồn chạy.
   */
  function fakeIdToken(claims: Record<string, unknown>): string {
    const bytes = new TextEncoder().encode(JSON.stringify(claims));
    const binary = String.fromCodePoint(...bytes);
    const payload = btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
    return `header.${payload}.signature`;
  }

  it('lấy được email, tên và ảnh', () => {
    const identity = readIdentityFromIdToken(
      fakeIdToken({ email: 'an@gmail.com', name: 'Nguyễn An', picture: 'https://x/an.jpg' }),
    );

    expect(identity).toEqual({
      email: 'an@gmail.com',
      name: 'Nguyễn An',
      picture: 'https://x/an.jpg',
    });
  });

  it('đọc đúng tên tiếng Việt có dấu', () => {
    const identity = readIdentityFromIdToken(
      fakeIdToken({ email: 'a@b.c', name: 'Lê Hoàng Đức' }),
    );

    expect(identity.name).toBe('Lê Hoàng Đức');
  });

  it('token thiếu email: báo lỗi tiếng Việt', () => {
    expect(() => readIdentityFromIdToken(fakeIdToken({ name: 'An' }))).toThrow(GoogleSignInError);
    expect(() => readIdentityFromIdToken(fakeIdToken({ name: 'An' }))).toThrow(/email/u);
  });

  it('token không đúng dạng: báo lỗi chứ không ném lỗi lạ', () => {
    expect(() => readIdentityFromIdToken('rác')).toThrow(GoogleSignInError);
    expect(() => readIdentityFromIdToken('a.!!!.c')).toThrow(GoogleSignInError);
  });
});

describe('đăng nhập khi chưa có dữ liệu khách', () => {
  it('vào thẳng tài khoản, không hỏi gì', async () => {
    const auth = useAuthStore();

    const outcome = await auth.beginSignIn(AN);

    expect(outcome).toBe('signed-in');
    expect(auth.ownerKey).toBe('an@gmail.com');
    expect(auth.label).toBe('Nguyễn An');
    expect(auth.isGuest).toBe(false);
  });

  it('ghi nhớ tài khoản cho lần mở sau', async () => {
    const auth = useAuthStore();

    await auth.beginSignIn(AN);

    expect(readPref('scoreboard.ownerKey')).toBe('an@gmail.com');
    expect(readPref('scoreboard.onboarded')).toBe('1');
  });
});

describe('đăng nhập khi đang có ván ở chế độ khách', () => {
  it('phải hỏi trước, và chưa đổi tài khoản', async () => {
    const auth = useAuthStore();
    const games = useGamesStore();
    await games.create(sampleGame);

    const outcome = await auth.beginSignIn(AN);

    expect(outcome).toBe('needs-merge-decision');
    expect(auth.ownerKey).toBe(GUEST_OWNER_KEY);
    expect(auth.guestGameCount).toBe(1);
    expect(auth.pendingIdentity?.email).toBe('an@gmail.com');
  });

  it('chọn chuyển: ván theo sang tài khoản mới', async () => {
    const auth = useAuthStore();
    const games = useGamesStore();
    await games.create({ ...sampleGame, name: 'Ván của khách' });
    await auth.beginSignIn(AN);

    await auth.finishSignIn(true);

    expect(auth.ownerKey).toBe('an@gmail.com');
    expect((await listGames('an@gmail.com')).games.map((g) => g.name)).toEqual(['Ván của khách']);
    expect((await listGames(GUEST_OWNER_KEY)).games).toHaveLength(0);
  });

  it('chọn để riêng: ván vẫn còn nguyên ở vùng khách', async () => {
    const auth = useAuthStore();
    const games = useGamesStore();
    await games.create({ ...sampleGame, name: 'Ván của khách' });
    await auth.beginSignIn(AN);

    await auth.finishSignIn(false);

    expect(auth.ownerKey).toBe('an@gmail.com');
    expect((await listGames(GUEST_OWNER_KEY)).games.map((g) => g.name)).toEqual(['Ván của khách']);
    expect((await listGames('an@gmail.com')).games).toHaveLength(0);
  });

  it('huỷ giữa đường: vẫn ở chế độ khách, không mất gì', async () => {
    const auth = useAuthStore();
    const games = useGamesStore();
    await games.create(sampleGame);
    await auth.beginSignIn(AN);

    auth.cancelSignIn();

    expect(auth.pendingIdentity).toBeNull();
    expect(auth.ownerKey).toBe(GUEST_OWNER_KEY);
    expect((await listGames(GUEST_OWNER_KEY)).games).toHaveLength(1);
  });
});

describe('danh sách ván tự nạp lại khi đổi tài khoản', () => {
  it('đăng nhập rồi đăng xuất thì danh sách đi theo vùng dữ liệu', async () => {
    const auth = useAuthStore();
    const games = useGamesStore();
    await games.create({ ...sampleGame, name: 'Ván của khách' });

    // Có ván ở chế độ khách nên phải qua bước quyết định; chọn để riêng.
    expect(await auth.beginSignIn(AN)).toBe('needs-merge-decision');
    await auth.finishSignIn(false);
    await waitFor(() => games.games.length === 0, { label: 'danh sách trống sau khi đăng nhập' });

    auth.signOut();
    await waitFor(() => games.games.length === 1, { label: 'thấy lại ván của khách' });

    expect(games.games[0]!.name).toBe('Ván của khách');
  });
});

describe('đăng xuất', () => {
  it('không xoá ván nào — đây là bản dữ liệu duy nhất trên máy', async () => {
    const auth = useAuthStore();
    await auth.beginSignIn(AN);
    const games = useGamesStore();
    await games.create({ ...sampleGame, name: 'Ván của An' });

    auth.signOut();

    expect(auth.isGuest).toBe(true);
    expect((await listGames('an@gmail.com')).games.map((g) => g.name)).toEqual(['Ván của An']);
  });

  it('đăng nhập lại là thấy lại đúng dữ liệu cũ', async () => {
    const auth = useAuthStore();
    await auth.beginSignIn(AN);
    const games = useGamesStore();
    await games.create({ ...sampleGame, name: 'Ván của An' });
    auth.signOut();

    await auth.beginSignIn(AN);
    await waitFor(() => games.games.length === 1, { label: 'nạp lại ván của tài khoản' });

    expect(games.games[0]!.name).toBe('Ván của An');
  });
});

describe('màn hình chào chỉ hiện một lần', () => {
  function testRouter() {
    const instance = createRouter({ history: createMemoryHistory(), routes });
    instance.beforeEach(onboardingGuard);
    return instance;
  }

  it('lần mở đầu tiên: mọi đường dẫn đều về màn hình chào', async () => {
    const router = testRouter();

    await router.push('/game/new');

    expect(router.currentRoute.value.name).toBe('welcome');
  });

  it('sau khi chọn chế độ khách: vào thẳng, không gặp lại màn hình chào', async () => {
    const auth = useAuthStore();
    auth.continueAsGuest();
    const router = testRouter();

    await router.push('/game/new');
    expect(router.currentRoute.value.name).toBe('new-game');

    await router.push('/welcome');
    expect(router.currentRoute.value.name).toBe('home');
  });

  it('sau khi đăng nhập: cũng không gặp lại màn hình chào', async () => {
    const auth = useAuthStore();
    await auth.beginSignIn(AN);
    const router = testRouter();

    await router.push('/');

    expect(router.currentRoute.value.name).toBe('home');
  });
});

describe('khi chưa cấu hình Client ID', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('app vẫn chạy, chỉ là không có đăng nhập', async () => {
    vi.stubEnv('VITE_GOOGLE_CLIENT_ID', '');
    const { isGoogleSignInConfigured } = await import('../../src/infra/googleAuth');

    expect(isGoogleSignInConfigured()).toBe(false);

    // Chế độ khách hoạt động đầy đủ.
    const games = useGamesStore();
    const created = await games.create(sampleGame);
    expect(created).not.toBeNull();
  });
});
