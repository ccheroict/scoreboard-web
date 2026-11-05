/**
 * Định dạng số theo vi-VN.
 */

import { describe, it, expect } from 'vitest';
import { formatNumber, formatPoints } from '../../src/domain/money';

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

