/**
 * Thiết lập chung cho test chạy trong jsdom.
 */

import 'fake-indexeddb/auto';
import { beforeEach } from 'vitest';

/**
 * jsdom dùng chung một `localStorage` cho mọi test trong cùng một file, nên tuỳ
 * chọn do test trước đặt (ví dụ tài khoản đang đăng nhập) sẽ thành trạng thái
 * ban đầu của test sau. Dọn trước mỗi test để thứ tự chạy không ảnh hưởng kết quả.
 */
beforeEach(() => {
  try {
    globalThis.localStorage?.clear();
  } catch {
    // Không có localStorage trong môi trường này thì cũng chẳng có gì để dọn.
  }
});
