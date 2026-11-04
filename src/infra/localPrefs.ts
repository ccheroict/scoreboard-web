/**
 * Vài tuỳ chọn nhỏ lưu trong localStorage.
 *
 * Chỉ dùng cho những thứ mất đi cũng không sao: tài khoản đang chọn, lần cuối
 * xem ván nào. Dữ liệu ván chơi nằm trong IndexedDB (xem `db.ts`) vì localStorage
 * quá nhỏ và ghi đồng bộ.
 *
 * Mọi lần truy cập đều bọc try/catch: ở chế độ riêng tư của Safari và khi người
 * dùng tắt lưu trữ theo trang, chỉ *đọc* `localStorage` thôi cũng ném lỗi, và
 * một tuỳ chọn không đọc được thì không được phép làm app không mở lên nổi.
 */

export function readPref(key: string): string | null {
  try {
    return globalThis.localStorage?.getItem(key) ?? null;
  } catch {
    return null;
  }
}

export function writePref(key: string, value: string): void {
  try {
    globalThis.localStorage?.setItem(key, value);
  } catch {
    // Không lưu được tuỳ chọn thì chấp nhận mất khi tải lại trang.
  }
}

export function removePref(key: string): void {
  try {
    globalThis.localStorage?.removeItem(key);
  } catch {
    // như trên
  }
}
