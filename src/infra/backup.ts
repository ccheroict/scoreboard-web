/**
 * Xuất và nhập dữ liệu dạng file JSON.
 *
 * Vì app không có server, **đây là cách duy nhất** để dữ liệu rời khỏi một chiếc
 * điện thoại: đổi máy, hay đơn giản là tự dọn dữ liệu trình duyệt, đều mất hết
 * nếu không có bản xuất. Nên luồng này được coi là tính năng chính, không phải
 * tiện ích phụ.
 *
 * Nguyên tắc khi nhập: **không bao giờ xoá dữ liệu đang có**. Mọi chế độ nhập
 * đều là thêm vào; chỗ duy nhất có thể ghi đè là ván trùng mã, và chỉ khi người
 * dùng chọn đúng chế độ đó.
 */

import { z } from 'zod';
import type { Game } from '../domain/types';
import {
  GameDataError,
  SCHEMA_VERSION,
  describeDataIssues,
  gameSchema,
  normalizeGame,
} from '../domain/schema';
import { newId } from '../domain/ids';
import { db } from './db';
import { listAllGames } from './gameRepo';

/** Nhãn nhận dạng file, để không nhập nhầm một file JSON bất kỳ. */
const APP_TAG = 'scoreboard-web';

export interface BackupFile {
  app: typeof APP_TAG;
  schemaVersion: number;
  exportedAt: number;
  games: Game[];
}

const backupSchema = z.object({
  app: z.literal(APP_TAG, {
    error: 'File này không phải bản xuất của app Sổ Điểm.',
  }),
  schemaVersion: z.number().int().min(1),
  exportedAt: z.number().int().nonnegative(),
  games: z.array(gameSchema),
});

/** Cách xử lý ván trong file mà trong máy đã có cùng mã. */
export type ImportMode =
  /** Lấy bản trong file, thay bản đang có. */
  | 'overwrite'
  /** Giữ cả hai: ván trong file được nhập với mã mới. */
  | 'keep-both';

export interface ImportResult {
  /** Số ván mới được thêm. */
  added: number;
  /** Số ván đang có bị thay bằng bản trong file. */
  overwritten: number;
  /** Số ván được nhập thành bản thứ hai vì trùng mã. */
  duplicated: number;
}

export function buildBackup(games: Game[], now: number = Date.now()): BackupFile {
  return { app: APP_TAG, schemaVersion: SCHEMA_VERSION, exportedAt: now, games };
}

/** Xuống dòng và thụt lề để file mở ra còn đọc được bằng mắt. */
export function serializeBackup(backup: BackupFile): string {
  return JSON.stringify(backup, null, 2);
}

/**
 * Đọc nội dung file xuất.
 *
 * @throws {GameDataError} với lý do tiếng Việt khi file không dùng được
 */
export function parseBackup(text: string): BackupFile {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new GameDataError('File không phải JSON hợp lệ. Có thể nó đã bị sửa hoặc tải thiếu.');
  }

  // Kiểm phiên bản trước khi kiểm hình dạng: file của bản app mới hơn có thể
  // chứa trường mà bản này chưa biết, và khi đó "thiếu trường X" là một thông
  // báo gây hiểu nhầm — vấn đề thật là app cần cập nhật.
  if (typeof raw === 'object' && raw !== null && 'schemaVersion' in raw) {
    const version = (raw as { schemaVersion: unknown }).schemaVersion;
    if (typeof version === 'number' && version > SCHEMA_VERSION) {
      throw new GameDataError(
        `File được tạo bởi phiên bản app mới hơn (v${version}). Hãy cập nhật app rồi nhập lại.`,
      );
    }
  }

  const result = backupSchema.safeParse(raw);
  if (!result.success) {
    throw new GameDataError(`File không dùng được — ${describeDataIssues(result.error)}`);
  }

  return {
    ...result.data,
    games: (result.data.games as Game[]).map(normalizeGame),
  };
}

/** Tên file gợi ý, có ngày để nhiều bản xuất không ghi đè lẫn nhau. */
export function backupFilename(now: number = Date.now()): string {
  const date = new Date(now);
  const stamp = [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0'),
  ].join('-');
  return `so-diem-${stamp}.json`;
}

/** Toàn bộ ván trong máy, kèm tên file gợi ý. */
export async function exportAllGames(
  now: number = Date.now(),
): Promise<{ filename: string; text: string; gameCount: number; broken: number }> {
  const { games, broken } = await listAllGames();
  return {
    filename: backupFilename(now),
    text: serializeBackup(buildBackup(games, now)),
    gameCount: games.length,
    // Bản ghi hỏng không xuất được; nói ra con số để người dùng biết bản xuất
    // không đầy đủ, thay vì phát hiện lúc đã đổi máy.
    broken: broken.length,
  };
}

/**
 * Nhập dữ liệu từ nội dung file.
 *
 * Mọi ván được gắn vào `ownerKey` hiện tại. Giữ nguyên chủ cũ nghe có vẻ "đúng"
 * hơn, nhưng kết quả thực tế là: khôi phục trên máy mới với một tài khoản khác
 * (hoặc ở chế độ khách) thì không thấy ván nào, và người dùng kết luận là mất
 * dữ liệu. Giao diện nói rõ điều này trước khi nhập.
 *
 * Chạy trong một giao dịch để không có chuyện nhập được nửa file.
 */
export async function importBackup(
  text: string,
  options: { mode: ImportMode; ownerKey: string; now?: number },
): Promise<ImportResult> {
  const backup = parseBackup(text);
  const now = options.now ?? Date.now();
  const result: ImportResult = { added: 0, overwritten: 0, duplicated: 0 };

  await db.transaction('rw', db.games, async () => {
    for (const game of backup.games) {
      const existing = await db.games.get(game.id);
      const owned: Game = { ...game, ownerKey: options.ownerKey };

      if (!existing) {
        await db.games.put(owned);
        result.added += 1;
        continue;
      }

      if (options.mode === 'overwrite') {
        await db.games.put(owned);
        result.overwritten += 1;
      } else {
        // Mã mới cho cả ván; người chơi và vòng giữ mã cũ vì chúng chỉ có nghĩa
        // trong phạm vi một ván, không trùng với ván khác được.
        await db.games.put({
          ...owned,
          id: newId(),
          name: `${owned.name} (bản nhập)`,
          updatedAt: now,
        });
        result.duplicated += 1;
      }
    }
  });

  return result;
}
