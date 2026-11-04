<script setup lang="ts">
/**
 * Màn hình chào, hiện đúng một lần ở lần mở đầu tiên.
 *
 * Hai lựa chọn đặt ngang hàng nhau, không có cái nào là "bỏ qua": dùng không
 * đăng nhập là cách dùng hợp lệ, và với một app lưu dữ liệu ngay trên máy thì
 * nó còn là cách dùng mặc định hợp lý.
 *
 * Màn hình cũng là nơi nói thẳng giới hạn quan trọng nhất — dữ liệu chỉ nằm
 * trên thiết bị này — để không ai mất ván chơi vì tưởng app có đồng bộ.
 */

import { ref } from 'vue';
import { useRouter } from 'vue-router';
import GoogleSignInButton from '../components/GoogleSignInButton.vue';
import { isGoogleSignInConfigured, type GoogleIdentity } from '../infra/googleAuth';
import { useAuthStore } from '../stores/authStore';

const router = useRouter();
const auth = useAuthStore();
const googleConfigured = isGoogleSignInConfigured();

/**
 * Icon lấy từ thư mục `public`.
 *
 * Ghép qua `BASE_URL` chứ không viết `src="/favicon.svg"` trong template: Vite
 * coi đường dẫn tĩnh trong thuộc tính `src` là một asset cần import, và app được
 * build với `base: './'` để deploy được vào thư mục con, nên đường dẫn tuyệt đối
 * sẽ trỏ sai chỗ.
 */
const logoUrl = `${import.meta.env.BASE_URL}favicon.svg`;

const isWorking = ref(false);

async function onIdentity(identity: GoogleIdentity) {
  isWorking.value = true;
  const outcome = await auth.beginSignIn(identity);
  isWorking.value = false;

  // Ở lần mở đầu tiên gần như không thể có ván cũ, nhưng nếu có (người dùng đã
  // dùng chế độ khách rồi xoá tuỳ chọn) thì câu hỏi gộp nằm ở màn hình tài khoản.
  if (outcome === 'needs-merge-decision') {
    await router.replace({ name: 'account' });
  } else {
    await router.replace({ name: 'home' });
  }
}

async function useAsGuest() {
  auth.continueAsGuest();
  await router.replace({ name: 'home' });
}
</script>

<template>
  <main class="pt-safe flex flex-1 flex-col justify-center gap-6 p-6">
    <div class="text-center">
      <img :src="logoUrl" alt="" class="mx-auto size-20 rounded-2xl" />
      <h1 class="mt-4 text-2xl font-bold text-ink-200">Sổ Điểm</h1>
      <p class="mt-2 text-ink-400">
        Ghi điểm cho cả bàn, cộng trừ tự động, kiểm tra tổng điểm mỗi vòng. Dùng được khi không có
        mạng.
      </p>
    </div>

    <div class="flex flex-col gap-3">
      <template v-if="googleConfigured">
        <GoogleSignInButton @identity="onIdentity" />

        <div class="flex items-center gap-3 py-1">
          <span class="h-px flex-1 bg-ink-800" />
          <span class="text-xs text-ink-400">hoặc</span>
          <span class="h-px flex-1 bg-ink-800" />
        </div>
      </template>

      <button type="button" class="btn btn-ghost" :disabled="isWorking" @click="useAsGuest">
        Dùng ngay, không cần đăng nhập
      </button>
    </div>

    <p class="text-center text-xs leading-relaxed text-ink-400">
      Dữ liệu được lưu ngay trên thiết bị này và không gửi đi đâu. Đăng nhập chỉ để chia dữ liệu
      theo tài khoản khi dùng chung máy — nó không đồng bộ sang máy khác. Muốn chuyển sang điện
      thoại khác, hãy dùng chức năng xuất dữ liệu.
    </p>
  </main>
</template>
