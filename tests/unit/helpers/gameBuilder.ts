/**
 * Trình dựng ván chơi cho test.
 *
 * Mục đích là để mỗi test chỉ nói đúng phần nó quan tâm. Ví dụ
 * `buildGame({ zeroSum: true, players: [['An', 0], ['Bình', 0]] })` đọc ra ngay
 * là "ván hai người, zero-sum bật", không bị lẫn giữa mười trường khác.
 */

import type { Game, Player, Round } from '../../../src/domain/types';

/** `[tên, điểm khởi đầu, vòng tham gia?, vòng rời?]` */
export type PlayerSpec = [string, number] | [string, number, number] | [string, number, number, number | null];

export interface GameSpec {
  /** Mã ván. Phải đặt khác nhau khi một test lưu nhiều ván cùng lúc. */
  id?: string;
  players: PlayerSpec[];
  /** Mỗi phần tử là một vòng: `{ tên: điểm }`. Tên nào thiếu là không tham gia. */
  rounds?: Record<string, number>[];
  zeroSum?: boolean;
  moneyPerPoint?: number | null;
  pointStep?: number;
  scoreOrder?: Game['scoreOrder'];
  status?: Game['status'];
  ownerKey?: string;
}

/** Id suy ra từ tên để test đọc được, ví dụ người "An" có id `p:An`. */
export function playerId(name: string): string {
  return `p:${name}`;
}

export function buildGame(spec: GameSpec): Game {
  const players: Player[] = spec.players.map(([name, initialScore, joinedAtRound, leftAfterRound]) => ({
    id: playerId(name),
    name,
    initialScore,
    joinedAtRound: joinedAtRound ?? 0,
    leftAfterRound: leftAfterRound ?? null,
  }));

  const rounds: Round[] = (spec.rounds ?? []).map((byName, index) => ({
    id: `r:${index}`,
    index,
    entries: Object.fromEntries(
      Object.entries(byName).map(([name, points]) => [playerId(name), points]),
    ),
    note: '',
    createdAt: 1_700_000_000_000 + index * 60_000,
  }));

  return {
    id: spec.id ?? 'g:test',
    schemaVersion: 1,
    ownerKey: spec.ownerKey ?? 'guest',
    name: 'Ván test',
    zeroSum: spec.zeroSum ?? false,
    moneyPerPoint: spec.moneyPerPoint ?? null,
    pointStep: spec.pointStep ?? 1,
    scoreOrder: spec.scoreOrder ?? 'high-to-low',
    status: spec.status ?? 'active',
    players,
    rounds,
    createdAt: 1_700_000_000_000,
    updatedAt: 1_700_000_000_000,
  };
}

/** Lấy kết quả của một người theo mã suy ra từ tên, để assert gọn hơn. */
export function standingOf<T extends { playerId: string }>(standings: T[], name: string): T {
  const found = standings.find((s) => s.playerId === playerId(name));
  if (!found) throw new Error(`Không có kết quả cho người chơi "${name}"`);
  return found;
}

/**
 * Lấy kết quả theo *tên hiển thị*.
 *
 * Dùng cho người chơi do chính app tạo ra (ví dụ thêm giữa ván), vì lúc đó mã là
 * UUID thật chứ không phải mã suy ra từ tên.
 */
export function standingNamed<T extends { name: string }>(standings: T[], name: string): T {
  const found = standings.find((s) => s.name === name);
  if (!found) throw new Error(`Không có kết quả cho người chơi "${name}"`);
  return found;
}
