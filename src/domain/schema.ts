/**
 * Kiểm tra dữ liệu ở biên của app.
 *
 * Mọi bản ghi đi vào từ IndexedDB hoặc từ file import đều phải qua đây. Lý do
 * không tin dữ liệu "của chính mình": nó đã nằm trên máy người dùng qua nhiều
 * phiên bản app, có thể bị sửa tay, bị cắt giữa lúc ghi, hoặc là file import từ
 * một bản cũ. Một bản ghi sai hình dạng mà lọt vào store sẽ làm trắng màn hình
 * ở một chỗ chẳng liên quan gì; chặn tại biên thì báo được đúng vấn đề.
 */

import { z } from 'zod';
import type { Game } from './types';
import { reindexRounds } from './scoring';

/**
 * Phiên bản cấu trúc dữ liệu hiện hành.
 *
 * Tăng số này khi hình dạng bản ghi đổi theo cách không tự đọc được nữa, và
 * thêm bước chuyển đổi tương ứng trong `migrateGame`.
 */
export const SCHEMA_VERSION = 1;

const playerSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  initialScore: z.number().int(),
  joinedAtRound: z.number().int().min(0),
  // Cho phép -1: xem ghi chú ở `Player.leftAfterRound` trong `types.ts`.
  leftAfterRound: z.number().int().min(-1).nullable(),
});

const roundSchema = z.object({
  id: z.string().min(1),
  index: z.number().int().min(0),
  /** Khoá là mã người chơi, giá trị là điểm nguyên (âm hoặc dương). */
  entries: z.record(z.string().min(1), z.number().int()),
  note: z.string(),
  createdAt: z.number().int().nonnegative(),
});

const gameShape = z.object({
  id: z.string().min(1),
  schemaVersion: z.number().int().min(1),
  ownerKey: z.string().min(1),
  name: z.string().min(1),
  zeroSum: z.boolean(),
  /**
   * Có `.default(1)` nên **không** cần tăng `SCHEMA_VERSION`: những ván lưu
   * trước khi có tuỳ chọn này vẫn đọc được, chỉ là nhận bước mặc định. Đúng theo
   * nguyên tắc ghi ở `SCHEMA_VERSION` — chỉ tăng phiên bản khi bản ghi cũ trở
   * nên *không tự đọc được*.
   */
  pointStep: z.number().int().positive().max(1000).default(1),
  /**
   * Ván cũ không có trường này mặc định xếp điểm cao trước, đúng hành vi của app
   * trước khi có lựa chọn hai chiều. Vì có default nên không cần tăng version.
   */
  scoreOrder: z.enum(['high-to-low', 'low-to-high']).default('high-to-low'),
  /**
   * Người cầm cờ. Tuỳ chọn, không có default: ván cũ không có trường này vẫn đọc
   * được và giữ nguyên hình dạng, nên không cần tăng `SCHEMA_VERSION`.
   */
  flagHolderId: z.string().min(1).nullable().optional(),
  // `moneyPerPoint` đã bị bỏ cùng tính năng quy đổi tiền. Ván cũ và file backup
  // cũ vẫn còn trường này; `z.object` mặc định lược bỏ khoá lạ nên vẫn đọc được
  // mà không cần tăng `SCHEMA_VERSION`.
  status: z.enum(['active', 'finished']),
  players: z.array(playerSchema),
  rounds: z.array(roundSchema),
  createdAt: z.number().int().nonnegative(),
  updatedAt: z.number().int().nonnegative(),
});

/**
 * Hình dạng bản ghi ván chơi.
 *
 * Chỉ hai bất biến được kiểm ở đây, và đều là loại **không sửa được tự động**:
 * mã người chơi trùng nhau (không biết điểm thuộc về ai) và điểm ghi cho người
 * không có trong ván (không biết đó là ai). Những lệch lạc có thể sửa chắc chắn
 * — thứ tự vòng, số thứ tự vòng bị hở — được `normalizeGame` xử lý thay vì từ
 * chối cả ván.
 */
export const gameSchema = gameShape
  .refine((game) => new Set(game.players.map((p) => p.id)).size === game.players.length, {
    error: 'Ván có hai người chơi dùng cùng một mã, không xác định được điểm của ai.',
  })
  .refine(
    (game) => {
      const ids = new Set(game.players.map((p) => p.id));
      return game.rounds.every((round) => Object.keys(round.entries).every((id) => ids.has(id)));
    },
    {
      error: 'Có vòng ghi điểm cho người chơi không tồn tại trong ván.',
    },
  );

/**
 * Sửa những lệch lạc vô hại về dạng chuẩn.
 *
 * Gọi *sau* khi đã kiểm hình dạng. Việc duy nhất nó làm là sắp lại vòng theo
 * thứ tự và đánh số liên tục từ 0 — bản ghi cũ hoặc file import có thể có vòng
 * đánh số hở (0, 1, 3) sau một lần xoá ở phiên bản trước, và điều đó không ảnh
 * hưởng gì tới điểm.
 */
export function normalizeGame(game: Game): Game {
  const sorted = [...game.rounds].sort((a, b) => a.index - b.index);
  const rounds = reindexRounds(sorted);

  const unchanged =
    rounds.length === game.rounds.length && rounds.every((r, i) => r === game.rounds[i]);

  return unchanged ? game : { ...game, rounds };
}

/**
 * Nâng cấp bản ghi từ phiên bản cũ.
 *
 * Hiện chỉ có một phiên bản nên hàm này chưa làm gì, nhưng tồn tại từ đầu để
 * chỗ cắm bước chuyển đổi là rõ ràng, và để bản ghi từ **phiên bản mới hơn**
 * (ví dụ người dùng import file tạo bởi bản app mới hơn trên máy khác) bị từ
 * chối tử tế thay vì được đọc sai.
 */
function migrateGame(raw: unknown): unknown {
  if (typeof raw === 'object' && raw !== null && 'schemaVersion' in raw) {
    const version = (raw as { schemaVersion: unknown }).schemaVersion;
    if (typeof version === 'number' && version > SCHEMA_VERSION) {
      throw new GameDataError(
        `Bản ghi được tạo bởi phiên bản app mới hơn (v${version}), bản đang dùng chỉ đọc được tới v${SCHEMA_VERSION}. Hãy cập nhật app rồi thử lại.`,
      );
    }
  }
  return raw;
}

/** Lỗi dữ liệu có thông báo tiếng Việt sẵn sàng hiện lên giao diện. */
export class GameDataError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'GameDataError';
  }
}

/**
 * Gộp các lỗi của zod thành một câu tiếng Việt đọc được.
 *
 * Thông báo mặc định của zod là tiếng Anh và nói theo ngôn ngữ kiểu dữ liệu
 * ("expected number, received string"). Ở đây chỉ cần nêu đúng trường nào sai,
 * vì người đọc là trọng tài đang nhìn một hộp thoại, không phải lập trình viên
 * đang đọc log.
 */
export function describeDataIssues(error: z.ZodError): string {
  const parts = error.issues.slice(0, 3).map((issue) => {
    const path = issue.path.length > 0 ? issue.path.join('.') : 'bản ghi';
    return `${path}: ${issue.message}`;
  });
  const more = error.issues.length > 3 ? ` (và ${error.issues.length - 3} lỗi khác)` : '';
  return parts.join('; ') + more;
}

/**
 * Điểm vào duy nhất của đường đọc dữ liệu: kiểm hình dạng rồi chuẩn hoá.
 *
 * @throws {GameDataError} khi bản ghi không dùng được, kèm lý do tiếng Việt.
 */
export function parseGame(raw: unknown): Game {
  const migrated = migrateGame(raw);
  const result = gameSchema.safeParse(migrated);

  if (!result.success) {
    throw new GameDataError(`Dữ liệu ván chơi không hợp lệ — ${describeDataIssues(result.error)}`);
  }

  return normalizeGame(result.data as Game);
}
