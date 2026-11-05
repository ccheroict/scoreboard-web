/**
 * Định dạng số theo vi-VN.
 *
 * Mọi chỗ hiển thị số trong app đều đi qua đây, để một ván chơi không lẫn lộn
 * giữa "1,500" và "1.500" (N3). Điểm dùng dấu `+`/`-` ASCII chứ không dùng dấu
 * trừ in ấn (U+2212): bảng điểm được copy sang Zalo (R10), và dấu trừ in ấn dán
 * sang nơi khác thường thành ô vuông hoặc không tìm/thay thế được.
 */

const pointsFormatter = new Intl.NumberFormat('vi-VN', {
  signDisplay: 'exceptZero',
  maximumFractionDigits: 0,
});

const plainNumberFormatter = new Intl.NumberFormat('vi-VN', {
  maximumFractionDigits: 0,
});

/**
 * Điểm kèm dấu: `+15`, `-30`, `0`.
 *
 * Số 0 không có dấu — "+0" trong bảng điểm chỉ gây rối.
 */
export function formatPoints(points: number): string {
  if (!Number.isFinite(points)) return '—';
  return pointsFormatter.format(points);
}

/** Số không dấu, dùng cho điểm khởi đầu và các chỗ dấu không mang nghĩa. */
export function formatNumber(value: number): string {
  if (!Number.isFinite(value)) return '—';
  return plainNumberFormatter.format(value);
}
