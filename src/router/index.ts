/**
 * Định tuyến.
 *
 * Dùng `createWebHashHistory` thay cho history API: app được deploy dạng tĩnh
 * (Cloudflare Pages / GitHub Pages / mở trực tiếp từ thư mục), và hash route
 * không cần cấu hình rewrite phía server để deep link hoạt động. Khi offline,
 * service worker cũng chỉ phải trả về đúng một `index.html`.
 *
 * `routes` được export riêng để test dựng router bằng memory history trên đúng
 * bộ tuyến thật, không phải một bản sao dễ lệch.
 */

import {
  createRouter,
  createWebHashHistory,
  type RouteLocationNormalized,
  type RouteRecordRaw,
} from 'vue-router';
import { useAuthStore } from '../stores/authStore';
import { readPref, removePref, writePref } from '../infra/localPrefs';

export const routes: RouteRecordRaw[] = [
  {
    path: '/welcome',
    name: 'welcome',
    component: () => import('../views/WelcomeView.vue'),
  },
  {
    path: '/',
    name: 'home',
    component: () => import('../views/HomeView.vue'),
  },
  {
    path: '/account',
    name: 'account',
    component: () => import('../views/AccountView.vue'),
  },
  {
    path: '/history',
    name: 'history',
    component: () => import('../views/HistoryView.vue'),
  },
  {
    path: '/game/new',
    name: 'new-game',
    component: () => import('../views/NewGameView.vue'),
  },
  {
    path: '/game/:id',
    name: 'game',
    component: () => import('../views/GameBoardView.vue'),
  },
  {
    path: '/game/:id/players',
    name: 'game-players',
    component: () => import('../views/PlayersView.vue'),
  },
  {
    path: '/game/:id/round/new',
    name: 'round-new',
    component: () => import('../views/RoundEntryView.vue'),
  },
  {
    // Nhập vòng mới và sửa vòng cũ dùng chung một view, nên luật kiểm tra điểm
    // không thể lệch nhau giữa hai trường hợp.
    path: '/game/:id/round/:roundId',
    name: 'round-edit',
    component: () => import('../views/RoundEntryView.vue'),
  },
  {
    // Mọi đường dẫn lạ (ví dụ link cũ sau khi đổi cấu trúc) quay về trang chủ
    // thay vì để người dùng nhìn màn hình trắng.
    path: '/:pathMatch(.*)*',
    redirect: '/',
  },
];

export const router = createRouter({
  history: createWebHashHistory(),
  routes,
  // Sang màn hình khác (kể cả sau khi lưu vòng) luôn bắt đầu từ đầu trang, nếu
  // không bảng điểm dài sẽ giữ nguyên vị trí cuộn cũ. Nút Back của trình duyệt
  // vẫn trả về đúng vị trí đã cuộn.
  scrollBehavior: (_to, _from, savedPosition) => savedPosition ?? { left: 0, top: 0 },
});

/**
 * Đưa người mở app lần đầu qua màn hình chào.
 *
 * Chỉ chặn đúng một lần, khi người dùng chưa từng chọn giữa đăng nhập và chế độ
 * khách. Sau đó mọi đường dẫn — kể cả deep link từ màn hình chính điện thoại —
 * đi thẳng tới đích, vì bắt một người đã dùng app hàng tháng xem lại màn hình
 * giới thiệu mỗi lần mở là vô nghĩa.
 *
 * Export riêng để test gắn được vào router của mình; nếu không thì luật này chỉ
 * tồn tại trên router thật và không có gì kiểm chứng.
 */
export const onboardingGuard: Parameters<typeof router.beforeEach>[0] = (to) => {
  const auth = useAuthStore();

  if (!auth.hasChosenMode && to.name !== 'welcome') {
    return { name: 'welcome', replace: true };
  }
  if (auth.hasChosenMode && to.name === 'welcome') {
    return { name: 'home', replace: true };
  }
  return true;
};

router.beforeEach(onboardingGuard);

/** Khoá localStorage nhớ màn hình ván chơi đang mở dở. */
export const LAST_SCREEN_PREF = 'scoreboard.lastScreen';

/** Những màn hình đáng quay lại khi mở app: mọi màn hình thuộc một ván. */
const RESUMABLE_ROUTES = new Set(['game', 'game-players', 'round-new', 'round-edit']);

/**
 * Ghi nhớ màn hình ván chơi đang mở, để mở lại app thì quay về đúng chỗ.
 *
 * Rời về trang chủ hay màn hình khác là chủ động thoát ván, nên xoá ghi nhớ:
 * không ai muốn bị kéo lại vào ván mình vừa bấm thoát ra.
 */
export function rememberScreen(to: RouteLocationNormalized): void {
  if (to.name && RESUMABLE_ROUTES.has(String(to.name))) {
    writePref(LAST_SCREEN_PREF, to.fullPath);
  } else if (to.name !== 'welcome') {
    removePref(LAST_SCREEN_PREF);
  }
}

/**
 * Lần điều hướng đầu tiên sau khi mở app (kể cả sau khi trình duyệt bị tắt cưỡng
 * bức hay máy treo): nếu đang vào trang chủ mà còn nhớ một ván đang dở thì đưa
 * thẳng về ván đó. Màn hình nhập điểm tự khôi phục nháp, nên người dùng thấy lại
 * đúng các ô vừa nhập.
 *
 * Chỉ chặn khi đích là trang chủ — mở bằng deep link thì tôn trọng deep link.
 * Ván đã bị xoá thì màn hình bảng điểm tự báo không tìm thấy.
 */
export function createResumeGuard(): Parameters<typeof router.beforeEach>[0] {
  let firstNavigation = true;
  return (to) => {
    if (!firstNavigation) return true;
    firstNavigation = false;

    if (to.name !== 'home') return true;
    const last = readPref(LAST_SCREEN_PREF);
    return last ? { path: last, replace: true } : true;
  };
}

router.beforeEach(createResumeGuard());
router.afterEach((to) => rememberScreen(to));
