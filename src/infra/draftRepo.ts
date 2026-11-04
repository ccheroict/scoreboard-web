/**
 * Lưu tạm vòng điểm đang nhập dở.
 *
 * Tình huống thật: trọng tài đang nhập điểm cho vòng thứ bảy thì có điện thoại
 * gọi đến, hoặc hệ điều hành thu hồi bộ nhớ của tab đang ẩn. Mở lại app mà thấy
 * các ô trống trơn thì phải hỏi lại cả bàn xem vừa ăn bao nhiêu — mất mát nhỏ về
 * dữ liệu nhưng rất khó chịu trong thực tế.
 *
 * Nháp được ghi theo từng ô vừa nhập, không chờ bấm lưu. Nó không phải dữ liệu
 * thật của ván: nháp bị bỏ đi ngay khi vòng được lưu, và mất nháp không bao giờ
 * làm sai điểm đã chốt.
 */

import { db, type DraftRecord } from './db';
import type { RoundDraft } from '../domain/types';

/** Khoá phân biệt nháp của vòng mới với nháp khi sửa từng vòng cũ. */
export function draftKey(gameId: string, roundKey: string): string {
  return `${gameId}|${roundKey}`;
}

export async function saveDraft(
  gameId: string,
  roundKey: string,
  draft: RoundDraft,
  now: number = Date.now(),
): Promise<void> {
  const record: DraftRecord = {
    key: draftKey(gameId, roundKey),
    gameId,
    roundIndex: draft.index,
    // Sao chép sang object thuần. Vòng đang nhập đến từ state của Vue, tức là
    // một Proxy, và IndexedDB ghi dữ liệu bằng `structuredClone` — thuật toán
    // này từ chối Proxy với lỗi `DataCloneError`. Ghi thẳng vào đây sẽ làm mọi
    // lần lưu nháp thất bại.
    entries: { ...draft.entries },
    note: draft.note,
    updatedAt: now,
  };
  await db.drafts.put(record);
}

/**
 * Đọc nháp đã lưu.
 *
 * Trả `null` khi không có, hoặc khi nháp thuộc một vòng khác với vòng đang mở —
 * điều xảy ra nếu có vòng được thêm/xoá kể từ lúc ghi nháp. Khi đó nháp không
 * còn ứng với thực tế nữa, và khôi phục nó sẽ đặt điểm vào sai vòng.
 */
export async function loadDraft(
  gameId: string,
  roundKey: string,
  expectedRoundIndex: number,
): Promise<RoundDraft | null> {
  const record = await db.drafts.get(draftKey(gameId, roundKey));
  if (!record) return null;
  if (record.roundIndex !== expectedRoundIndex) {
    await db.drafts.delete(record.key);
    return null;
  }

  return { index: record.roundIndex, entries: record.entries, note: record.note };
}

export async function clearDraft(gameId: string, roundKey: string): Promise<void> {
  await db.drafts.delete(draftKey(gameId, roundKey));
}

/** Dọn mọi nháp của một ván, dùng khi ván bị xoá. */
export async function clearDraftsForGame(gameId: string): Promise<void> {
  await db.drafts.where('gameId').equals(gameId).delete();
}

/** Có nháp nào không — dùng cho test và cho việc dọn dẹp. */
export async function countDrafts(): Promise<number> {
  return db.drafts.count();
}
