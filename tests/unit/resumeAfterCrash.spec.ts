/**
 * Mở lại app sau khi trình duyệt bị tắt cưỡng bức: quay về đúng ván đang dở.
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { createMemoryHistory, createRouter } from 'vue-router';
import { LAST_SCREEN_PREF, createResumeGuard, rememberScreen, routes } from '../../src/router';
import { readPref, writePref } from '../../src/infra/localPrefs';

function makeRouter() {
  const router = createRouter({ history: createMemoryHistory(), routes });
  router.beforeEach(createResumeGuard());
  router.afterEach((to) => rememberScreen(to));
  return router;
}

beforeEach(() => {
  localStorage.clear();
});

describe('nhớ màn hình đang mở', () => {
  it('vào màn hình nhập điểm thì ghi nhớ đường dẫn', async () => {
    const router = makeRouter();
    await router.push('/game/g1/round/new');

    expect(readPref(LAST_SCREEN_PREF)).toBe('/game/g1/round/new');
  });

  it('chủ động về trang chủ thì quên ván, không kéo lại lần sau', async () => {
    const router = makeRouter();
    await router.push('/game/g1');
    await router.push('/');

    expect(readPref(LAST_SCREEN_PREF)).toBeNull();
  });
});

describe('mở lại app', () => {
  it('đang mở ván dở thì vào thẳng màn hình đó thay vì trang chủ', async () => {
    writePref(LAST_SCREEN_PREF, '/game/g1/round/new');
    const router = makeRouter();

    await router.push('/');

    expect(router.currentRoute.value.fullPath).toBe('/game/g1/round/new');
  });

  it('không có ván dở thì ở lại trang chủ', async () => {
    const router = makeRouter();

    await router.push('/');

    expect(router.currentRoute.value.name).toBe('home');
  });

  it('chỉ chuyển hướng lần mở đầu tiên, về trang chủ sau đó vẫn được', async () => {
    writePref(LAST_SCREEN_PREF, '/game/g1');
    const router = makeRouter();
    await router.push('/');
    await router.push('/');

    expect(router.currentRoute.value.name).toBe('home');
  });

  it('mở bằng deep link thì giữ deep link', async () => {
    writePref(LAST_SCREEN_PREF, '/game/g1');
    const router = makeRouter();

    await router.push('/history');

    expect(router.currentRoute.value.name).toBe('history');
  });
});
