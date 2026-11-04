/**
 * Định dạng số và quy đổi điểm ra tiền.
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

const moneyFormatter = new Intl.NumberFormat('vi-VN', {
  style: 'currency',
  currency: 'VND',
  maximumFractionDigits: 0,
});

const signedMoneyFormatter = new Intl.NumberFormat('vi-VN', {
  style: 'currency',
  currency: 'VND',
  maximumFractionDigits: 0,
  signDisplay: 'exceptZero',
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

/**
 * Quy đổi điểm ra tiền.
 *
 * Trả `null` khi ván không đặt mệnh giá — gọi là "không quy đổi", khác hẳn với
 * "quy đổi ra 0 đồng", nên giao diện ẩn hẳn phần tiền thay vì hiện 0 ₫.
 * Kết quả được làm tròn về số nguyên đồng; mệnh giá lẻ (ví dụ 500,5 ₫/điểm) là
 * chuyện có thật nhưng tiền Việt không có đơn vị nhỏ hơn đồng.
 */
export function pointsToMoney(points: number, moneyPerPoint: number | null): number | null {
  if (moneyPerPoint === null || !Number.isFinite(moneyPerPoint)) return null;
  if (!Number.isFinite(points)) return null;
  return Math.round(points * moneyPerPoint);
}

/** `1.500.000 ₫`, hoặc `+1.500.000 ₫` khi cần thấy rõ ăn hay thua. */
export function formatMoney(amount: number, options?: { signed?: boolean }): string {
  if (!Number.isFinite(amount)) return '—';
  return options?.signed ? signedMoneyFormatter.format(amount) : moneyFormatter.format(amount);
}

/** Tiện cho giao diện: đổi điểm sang chuỗi tiền, `null` khi ván không quy đổi. */
export function formatPointsAsMoney(
  points: number,
  moneyPerPoint: number | null,
  options?: { signed?: boolean },
): string | null {
  const amount = pointsToMoney(points, moneyPerPoint);
  return amount === null ? null : formatMoney(amount, options);
}
