/**
 * Định dạng số và quy đổi tiền.
 *
 * Các test so sánh chuỗi sau khi chuẩn hoá khoảng trắng: `Intl` chèn khoảng
 * trắng hẹp không ngắt (U+00A0 / U+202F) trước ký hiệu tiền, khác nhau giữa các
 * bản ICU, và đó không phải điều app quan tâm.
 */

import { describe, it, expect } from 'vitest';
import {
  formatMoney,
  formatNumber,
  formatPoints,
  formatPointsAsMoney,
  pointsToMoney,
} from '../../src/domain/money';

/** Đổi mọi loại khoảng trắng thành dấu cách thường. */
function norm(text: string | null): string | null {
  return text === null ? null : text.replace(/\s+/gu, ' ').trim();
}

describe('formatPoints', () => {
  it('điểm dương có dấu +, điểm âm có dấu -, số 0 không dấu', () => {
    expect(formatPoints(15)).toBe('+15');
    expect(formatPoints(-30)).toBe('-30');
    expect(formatPoints(0)).toBe('0');
  });

  it('phân cách nghìn theo kiểu Việt Nam', () => {
    expect(formatPoints(1500)).toBe('+1.500');
    expect(formatPoints(-1234567)).toBe('-1.234.567');
  });

  it('số không hợp lệ hiện gạch ngang thay vì "NaN"', () => {
    expect(formatPoints(Number.NaN)).toBe('—');
  });
});

describe('formatNumber', () => {
  it('không thêm dấu cho số dương, vì điểm khởi đầu không mang nghĩa ăn/thua', () => {
    expect(formatNumber(100)).toBe('100');
    expect(formatNumber(-50)).toBe('-50');
    expect(formatNumber(1500)).toBe('1.500');
  });
});

describe('pointsToMoney', () => {
  it('nhân điểm với mệnh giá', () => {
    expect(pointsToMoney(15, 1000)).toBe(15000);
    expect(pointsToMoney(-30, 1000)).toBe(-30000);
  });

  it('ván không đặt mệnh giá thì không quy đổi, trả null chứ không trả 0', () => {
    expect(pointsToMoney(15, null)).toBeNull();
  });

  it('làm tròn về số nguyên đồng', () => {
    expect(pointsToMoney(3, 500.5)).toBe(1502);
  });
});

describe('formatMoney', () => {
  it('hiện tiền theo định dạng Việt Nam', () => {
    expect(norm(formatMoney(1500000))).toBe('1.500.000 ₫');
  });

  it('có thể kèm dấu để thấy ngay ăn hay thua', () => {
    expect(norm(formatMoney(30000, { signed: true }))).toBe('+30.000 ₫');
    expect(norm(formatMoney(-30000, { signed: true }))).toBe('-30.000 ₫');
  });
});

describe('formatPointsAsMoney', () => {
  it('ghép quy đổi và định dạng trong một bước', () => {
    expect(norm(formatPointsAsMoney(-30, 1000, { signed: true }))).toBe('-30.000 ₫');
  });

  it('trả null khi ván không quy đổi tiền, để giao diện ẩn hẳn phần tiền', () => {
    expect(formatPointsAsMoney(-30, null)).toBeNull();
  });
});
