/**
 * Danh tính người dùng và vùng dữ liệu tương ứng.
 *
 * Giới hạn cần nói rõ: app **không có backend**. Không có server nào xác thực
 * token, nên đăng nhập ở đây không phải là một lớp bảo mật và cũng không chống
 * được spam — ai mở devtools cũng đặt được `ownerKey` thành bất cứ gì. Giá trị
 * thật của nó là: đặt tên cho người đang dùng, và chia dữ liệu trong máy theo
 * tài khoản để một chiếc điện thoại dùng chung không trộn lẫn các ván.
 *
 * Đăng nhập **không bắt buộc**. Chế độ khách là một lựa chọn ngang hàng, không
 * phải phiên bản bị cắt bớt: mọi tính năng đều dùng được, chỉ khác là dữ liệu
 * nằm trong vùng `guest`.
 */

import { defineStore } from 'pinia';
import { computed, ref } from 'vue';
import { readPref, removePref, writePref } from '../infra/localPrefs';
import { countGames, reassignOwner } from '../infra/gameRepo';
import type { GoogleIdentity } from '../infra/googleAuth';

/** Vùng dữ liệu khi dùng mà không đăng nhập. */
export const GUEST_OWNER_KEY = 'guest';

const OWNER_KEY_PREF = 'scoreboard.ownerKey';
const DISPLAY_NAME_PREF = 'scoreboard.displayName';
const PICTURE_PREF = 'scoreboard.picture';
const ONBOARDED_PREF = 'scoreboard.onboarded';

/** Kết quả của bước nhận danh tính từ Google. */
export type SignInOutcome =
  /** Đã vào tài khoản, không có gì phải hỏi thêm. */
  | 'signed-in'
  /** Đang ở chế độ khách và có ván cũ: cần hỏi người dùng có chuyển sang không. */
  | 'needs-merge-decision';

export const useAuthStore = defineStore('auth', () => {
  /** Email khi đã đăng nhập, `'guest'` khi chưa. Quyết định thấy ván nào. */
  const ownerKey = ref<string>(readPref(OWNER_KEY_PREF) ?? GUEST_OWNER_KEY);
  const displayName = ref<string | null>(readPref(DISPLAY_NAME_PREF));
  const picture = ref<string | null>(readPref(PICTURE_PREF));

  /**
   * Người dùng đã từng chọn giữa "đăng nhập" và "dùng ngay" hay chưa.
   *
   * Dùng để chỉ hiện màn hình chào đúng một lần. Ai đã chọn chế độ khách thì lần
   * sau mở app vào thẳng danh sách ván, không bị hỏi lại mỗi lần.
   */
  const hasChosenMode = ref<boolean>(readPref(ONBOARDED_PREF) === '1');

  const isGuest = computed(() => ownerKey.value === GUEST_OWNER_KEY);
  /** Tên hiển thị trên giao diện; chế độ khách thì gọi là "Khách". */
  const label = computed(() => (isGuest.value ? 'Khách' : (displayName.value ?? ownerKey.value)));

  /** Danh tính đang chờ người dùng quyết định có gộp dữ liệu khách hay không. */
  const pendingIdentity = ref<GoogleIdentity | null>(null);
  /** Số ván đang nằm ở vùng khách, để câu hỏi gộp nói được con số cụ thể. */
  const guestGameCount = ref(0);

  function markChosen() {
    hasChosenMode.value = true;
    writePref(ONBOARDED_PREF, '1');
  }

  /** Ghi nhận một danh tính và chuyển sang vùng dữ liệu của nó. */
  function adoptIdentity(identity: {
    email: string;
    name?: string | null;
    picture?: string | null;
  }) {
    ownerKey.value = identity.email;
    displayName.value = identity.name ?? identity.email;
    picture.value = identity.picture ?? null;

    writePref(OWNER_KEY_PREF, ownerKey.value);
    writePref(DISPLAY_NAME_PREF, displayName.value);
    if (picture.value) writePref(PICTURE_PREF, picture.value);
    else removePref(PICTURE_PREF);

    markChosen();
  }

  /** Chọn dùng app mà không đăng nhập. */
  function continueAsGuest() {
    markChosen();
  }

  /**
   * Bước đầu khi Google trả về danh tính.
   *
   * Nếu đang ở chế độ khách mà đã có ván, phải hỏi trước: những ván ấy là bản
   * duy nhất trên máy này, nên không được tự ý chuyển chủ cũng không được âm
   * thầm để chúng biến mất khỏi danh sách.
   */
  async function beginSignIn(identity: GoogleIdentity): Promise<SignInOutcome> {
    if (ownerKey.value === GUEST_OWNER_KEY) {
      const count = await countGames(GUEST_OWNER_KEY);
      if (count > 0) {
        pendingIdentity.value = identity;
        guestGameCount.value = count;
        return 'needs-merge-decision';
      }
    }

    adoptIdentity(identity);
    return 'signed-in';
  }

  /**
   * Hoàn tất đăng nhập sau khi người dùng quyết định về dữ liệu khách.
   *
   * Chuyển chủ sở hữu **trước** khi đổi `ownerKey`: danh sách ván tự nạp lại khi
   * `ownerKey` đổi, nên làm ngược thứ tự sẽ có một nhịp danh sách trống.
   */
  async function finishSignIn(transferGuestGames: boolean): Promise<void> {
    const identity = pendingIdentity.value;
    if (!identity) return;

    if (transferGuestGames) {
      await reassignOwner(GUEST_OWNER_KEY, identity.email);
    }

    pendingIdentity.value = null;
    guestGameCount.value = 0;
    adoptIdentity(identity);
  }

  function cancelSignIn(): void {
    pendingIdentity.value = null;
    guestGameCount.value = 0;
  }

  /**
   * Về chế độ khách.
   *
   * Không xoá ván nào: dữ liệu vẫn nằm trong máy dưới `ownerKey` cũ, đăng nhập
   * lại là thấy lại. Xoá dữ liệu khi đăng xuất sẽ là cái bẫy mất dữ liệu, vì
   * đây là bản sao duy nhất (không có server).
   */
  function signOut() {
    ownerKey.value = GUEST_OWNER_KEY;
    displayName.value = null;
    picture.value = null;

    removePref(OWNER_KEY_PREF);
    removePref(DISPLAY_NAME_PREF);
    removePref(PICTURE_PREF);
  }

  return {
    ownerKey,
    displayName,
    picture,
    hasChosenMode,
    isGuest,
    label,
    pendingIdentity,
    guestGameCount,
    adoptIdentity,
    continueAsGuest,
    beginSignIn,
    finishSignIn,
    cancelSignIn,
    signOut,
  };
});
