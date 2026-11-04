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

import { createRouter, createWebHashHistory, type RouteRecordRaw } from 'vue-router';
import { useAuthStore } from '../stores/authStore';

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
