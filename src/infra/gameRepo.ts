/**
 * Đọc/ghi ván chơi.
 *
 * Đây là biên duy nhất giữa app và chỗ lưu dữ liệu. Phần còn lại của app chỉ
 * biết tới các hàm trong file này, nên nếu sau này có backend thật thì chỉ cần
 * thay phần ruột ở đây, không phải sửa giao diện.
 *
 * Hai quy tắc của biên này:
 * - **Ghi**: dữ liệu được kiểm trước khi lưu, để một lỗi lập trình không âm
 *   thầm biến thành bản ghi hỏng mà chỉ nổ ra vài tuần sau.
 * - **Đọc**: mỗi bản ghi được kiểm lại; bản ghi hỏng *không* làm sập cả danh
 *   sách mà được tách riêng để giao diện báo cho người dùng.
 */

import { db } from './db';
import type { Game } from '../domain/types';
import { GameDataError, parseGame } from '../domain/schema';
import { clearDraftsForGame } from './draftRepo';

/** Một bản ghi không đọc được, kèm lý do để hiện lên giao diện. */
export interface BrokenRecord {
  id: string;
  reason: string;
}

export interface GameListResult {
  /** Các ván đọc được, mới nhất trước. */
  games: Game[];
  /**
   * Các bản ghi phải bỏ qua.
   *
   * Tách riêng thay vì ném lỗi: một ván hỏng trong mười ván thì người dùng nên
   * thấy chín ván còn lại kèm một lời cảnh báo, chứ không phải một trang trắng.
   */
  broken: BrokenRecord[];
}

function reasonOf(error: unknown): string {
  if (error instanceof GameDataError) return error.message;
  return error instanceof Error ? error.message : String(error);
}

/** Mới nhất trước; cùng thời điểm thì theo tên để thứ tự không nhảy giữa các lần vẽ. */
function byNewest(a: Game, b: Game): number {
  return b.updatedAt - a.updatedAt || b.createdAt - a.createdAt || a.name.localeCompare(b.name, 'vi');
}

function toListResult(records: unknown[]): GameListResult {
  const games: Game[] = [];
  const broken: BrokenRecord[] = [];

  for (const record of records) {
    try {
      games.push(parseGame(record));
    } catch (error) {
      const id =
        typeof record === 'object' && record !== null && typeof (record as Game).id === 'string'
          ? (record as Game).id
          : '(không rõ)';
      broken.push({ id, reason: reasonOf(error) });
    }
  }

  games.sort(byNewest);
  return { games, broken };
}

/**
 * Lưu một ván (thêm mới hoặc ghi đè).
 *
 * @throws {GameDataError} khi ván không hợp lệ — tốt hơn là chặn tại đây so với
 *         việc lưu được rồi lần sau mở lên không đọc nổi.
 */
export async function saveGame(game: Game): Promise<Game> {
  // Lưu bản đã chuẩn hoá, để dữ liệu trong máy luôn ở đúng một dạng.
  const canonical = parseGame(game);
  await db.games.put(canonical);
  return canonical;
}

/**
 * Lấy một ván theo mã.
 *
 * Trả `null` khi không có. Khác với danh sách, bản ghi hỏng ở đây sẽ **ném lỗi**:
 * người dùng vừa bấm vào đúng ván này, nên lý do không mở được chính là câu trả
 * lời cần đưa ra, không thể im lặng bỏ qua.
 *
 * @throws {GameDataError} khi bản ghi tồn tại nhưng không đọc được.
 */
export async function getGame(id: string): Promise<Game | null> {
  const record = await db.games.get(id);
  if (!record) return null;
  return parseGame(record);
}

/** Toàn bộ ván của một tài khoản. */
export async function listGames(ownerKey: string): Promise<GameListResult> {
  const records = await db.games.where('ownerKey').equals(ownerKey).toArray();
  return toListResult(records);
}

/** Toàn bộ ván trong máy, bất kể tài khoản — dùng cho export (R10). */
export async function listAllGames(): Promise<GameListResult> {
  const records = await db.games.toArray();
  return toListResult(records);
}

/** Xoá ván, kèm mọi vòng đang nhập dở của nó để không còn rác lại. */
export async function deleteGame(id: string): Promise<void> {
  await db.games.delete(id);
  await clearDraftsForGame(id);
}

/**
 * Chuyển chủ sở hữu của các ván đang ở chế độ khách sang một tài khoản (R1).
 *
 * Chạy trong một giao dịch: nếu đứt giữa đường thì không có ván nào bị chuyển
 * một nửa rồi biến mất khỏi cả hai danh sách.
 *
 * @returns số ván đã chuyển
 */
export async function reassignOwner(from: string, to: string): Promise<number> {
  if (from === to) return 0;

  return db.transaction('rw', db.games, async () => {
    const records = await db.games.where('ownerKey').equals(from).toArray();
    for (const record of records) {
      await db.games.put({ ...record, ownerKey: to });
    }
    return records.length;
  });
}

/** Đếm số ván của một tài khoản, không cần đọc nội dung. */
export async function countGames(ownerKey: string): Promise<number> {
  return db.games.where('ownerKey').equals(ownerKey).count();
}

/**
 * Xoá sạch dữ liệu ván chơi.
 *
 * Dùng cho test và cho tuỳ chọn "thay toàn bộ" khi import (R10). Không nối với
 * nút nào trên giao diện mà không có bước xác nhận.
 */
export async function deleteAllGames(): Promise<void> {
  await db.games.clear();
}
