/**
 * Kết nối IndexedDB.
 *
 * Dùng IndexedDB chứ không dùng localStorage vì ba lý do: localStorage giới hạn
 * khoảng 5MB, chỉ chứa được chuỗi (phải tự JSON hoá mỗi lần đọc/ghi), và ghi
 * đồng bộ nên làm nghẽn giao diện ngay giữa lúc trọng tài đang nhập điểm.
 *
 * Toàn bộ một ván chơi — người chơi, các vòng, điểm — nằm trong **một** bản ghi.
 * Đó là chủ ý: thao tác nào cũng đọc/ghi cả ván (tổng điểm phụ thuộc mọi vòng),
 * nên tách bảng chỉ thêm việc ghép lại và thêm nguy cơ ghi nửa vời.
 */

import Dexie, { type Table } from 'dexie';
import type { Game } from '../domain/types';

export const DB_NAME = 'scoreboard';

/**
 * Vòng điểm đang nhập dở, lưu tạm để không mất khi thoát giữa đường.
 *
 * Tách khỏi bảng `games` vì đây là dữ liệu tạm: nó có thể bị bỏ đi bất cứ lúc
 * nào mà không ảnh hưởng tới ván chơi, và trộn nó vào bản ghi ván sẽ làm mọi
 * lần ghi nháp trở thành một lần ghi lại cả ván.
 */
export interface DraftRecord {
  /** `${gameId}|${roundKey}` — `roundKey` là `'new'` hoặc mã vòng đang sửa. */
  key: string;
  gameId: string;
  roundIndex: number;
  entries: Record<string, number | null>;
  note: string;
  updatedAt: number;
}

class ScoreboardDb extends Dexie {
  /** Mỗi bản ghi là một ván chơi trọn vẹn. */
  games!: Table<Game, string>;
  /** Vòng đang nhập dở, mỗi ván/vòng một bản ghi. */
  drafts!: Table<DraftRecord, string>;

  constructor(name: string = DB_NAME) {
    // `strict`: chỉ báo ghi xong khi dữ liệu đã thực sự xuống đĩa. Mặc định của
    // Chrome là `relaxed` — nhanh hơn, nhưng máy treo rồi khởi động lại thì có
    // thể mất lần ghi cuối dù app đã tưởng là lưu xong. Bản ghi ở đây rất nhỏ,
    // nên cái giá vài mili giây mỗi lần ghi là đáng. Trình duyệt khác bỏ qua
    // tuỳ chọn này.
    super(name, { chromeTransactionDurability: 'strict' });
    this.version(1).stores({
      // `ownerKey` để lọc theo tài khoản (R1), `status` để tách ván đang chơi
      // khỏi ván đã xong, `createdAt` để sắp theo thời gian.
      games: 'id, ownerKey, status, createdAt, [ownerKey+status]',
      // `gameId` để dọn hết nháp của một ván khi ván bị xoá.
      drafts: 'key, gameId',
    });
  }
}

export const db = new ScoreboardDb();
