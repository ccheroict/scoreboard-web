/**
 * Kết xuất bảng điểm thành văn bản để gửi qua Zalo/Messenger (R10).
 *
 * Định dạng chỉ dùng chữ thường và khoảng trắng — không khung, không emoji,
 * không Markdown. Lý do: các app nhắn tin ở Việt Nam hiển thị tin nhắn bằng phông
 * chữ tỉ lệ (không phải phông đơn cách), nên mọi cố gắng vẽ bảng bằng ký tự đều
 * biến thành một khối chữ xô lệch. Có đệm khoảng trắng để căn cột cho trường hợp
 * người nhận xem bằng phông đơn cách, nhưng nội dung đọc được mà không cần nó.
 */

import type { Game } from './types';
import { computeStandings, sortByRank } from './scoring';
import { formatMoney, formatPoints, pointsToMoney } from './money';

/** Chiều rộng cột tên, đủ cho phần lớn tên gọi trong một bàn chơi. */
const NAME_WIDTH = 10;
const POINTS_WIDTH = 6;

function formatDate(timestamp: number): string {
  return new Intl.DateTimeFormat('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(new Date(timestamp));
}

/**
 * Bảng điểm dạng văn bản.
 *
 * Gồm tên ván, số vòng, ngày, rồi danh sách theo hạng kèm điểm và tiền (nếu ván
 * có quy đổi). Người đã rời ván được ghi chú, vì nhìn bảng mà không có thông tin
 * đó thì tưởng họ bỏ mấy vòng cuối không ăn gì.
 */
export function scoreboardToText(game: Game): string {
  const lines: string[] = [];

  lines.push(game.name);

  const roundsLabel = game.rounds.length === 1 ? '1 vòng' : `${game.rounds.length} vòng`;
  lines.push(`${roundsLabel} · ${formatDate(game.createdAt)}`);
  lines.push('');

  const ranked = sortByRank(computeStandings(game));

  for (const standing of ranked) {
    const name = standing.name.padEnd(NAME_WIDTH, ' ');
    const points = formatPoints(standing.total).padStart(POINTS_WIDTH, ' ');

    const amount = pointsToMoney(standing.total, game.moneyPerPoint);
    const money = amount === null ? '' : `  ${formatMoney(amount, { signed: true })}`;

    lines.push(`${standing.rank}. ${name}${points}${money}`.trimEnd());
  }

  if (game.moneyPerPoint !== null) {
    lines.push('');
    lines.push(`(1 điểm = ${formatMoney(game.moneyPerPoint)})`);
  }

  return lines.join('\n');
}
