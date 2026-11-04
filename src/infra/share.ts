/**
 * Chia sẻ văn bản và tải file xuống.
 *
 * Trình duyệt điện thoại rất khác nhau ở hai việc này, nên mỗi hàm đều có đường
 * lùi và **nói ra** nó đã làm gì, để giao diện báo đúng ("đã sao chép" khác "đã
 * mở bảng chia sẻ") thay vì khẳng định một việc có thể đã không xảy ra.
 */

export type ShareOutcome =
  /** Đã mở bảng chia sẻ của hệ điều hành. */
  | 'shared'
  /** Đã sao chép vào bộ nhớ tạm. */
  | 'copied'
  /** Không làm được; giao diện nên hiện văn bản ra cho người dùng tự chọn. */
  | 'unavailable';

/**
 * Gửi văn bản đi, ưu tiên bảng chia sẻ của hệ điều hành.
 *
 * Web Share API là đường tốt nhất trên điện thoại vì nó đưa thẳng tới Zalo.
 * Người dùng bấm huỷ bảng chia sẻ cũng ném lỗi `AbortError`; đó không phải lỗi,
 * nên không được rơi xuống đường sao chép và báo "đã sao chép" trong khi họ vừa
 * chủ động huỷ.
 */
export async function shareText(text: string, title: string): Promise<ShareOutcome> {
  if (typeof navigator.share === 'function') {
    try {
      await navigator.share({ title, text });
      return 'shared';
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return 'shared';
      // Các lỗi khác (ví dụ không được phép) thì thử sao chép.
    }
  }

  return copyText(text);
}

/** Sao chép vào bộ nhớ tạm. Cần secure context, nên có thể không dùng được. */
export async function copyText(text: string): Promise<ShareOutcome> {
  if (typeof navigator.clipboard?.writeText === 'function') {
    try {
      await navigator.clipboard.writeText(text);
      return 'copied';
    } catch {
      return 'unavailable';
    }
  }
  return 'unavailable';
}

/**
 * Tải một chuỗi xuống thành file.
 *
 * Dùng thẻ `<a download>` với blob URL — cách duy nhất chạy được mà không cần
 * server. URL được thu hồi sau một nhịp, vì thu hồi ngay lập tức làm Safari huỷ
 * luôn lần tải.
 */
export function downloadTextFile(filename: string, text: string, mimeType = 'application/json'): void {
  const blob = new Blob([text], { type: `${mimeType};charset=utf-8` });
  const url = URL.createObjectURL(blob);

  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.rel = 'noopener';
  document.body.append(anchor);
  anchor.click();
  anchor.remove();

  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
