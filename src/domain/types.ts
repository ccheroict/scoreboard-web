/**
 * Mô hình dữ liệu của một ván chơi.
 *
 * Nguyên tắc xuyên suốt: **chỉ lưu dữ liệu gốc, không lưu dữ liệu tính được**.
 * Ván chơi chỉ chứa điểm khởi đầu của từng người và điểm ăn/thua của từng vòng.
 * Tổng điểm và xếp hạng đều được tính lại mỗi lần cần dùng
 * (xem `scoring.ts`). Nhờ vậy sửa hay xoá một vòng không bao giờ làm tổng bị
 * lệch, vì không có bản sao nào để đồng bộ sai (N4, R6).
 */

/** Trạng thái ván: đang chơi hoặc đã chốt. */
export type GameStatus = 'active' | 'finished';

/**
 * Chiều xếp hạng của bảng tổng kết.
 *
 * Một số trò coi điểm cao là tốt (tiến lên), số khác coi điểm thấp là tốt
 * (golf, một số cách tính phạt). Giá trị này chỉ đổi hạng và thứ tự bảng tổng
 * kết; không đổi thứ tự cột của bảng chi tiết từng vòng.
 */
export type ScoreOrder = 'high-to-low' | 'low-to-high';

/**
 * Một người chơi trong ván.
 *
 * `joinedAtRound` và `leftAfterRound` xác định khoảng vòng mà người này có mặt.
 * Mô hình dùng *số thứ tự vòng* chứ không phải cờ `đã rời/chưa rời`, vì trọng
 * tài có thể sửa lại một vòng cũ sau khi ai đó đã rời ván: với cờ boolean, bản
 * ghi điểm hợp lệ của họ ở vòng cũ sẽ bị coi là sai (R6 + R7 cùng lúc).
 */
export interface Player {
  id: string;
  name: string;
  /** Điểm lúc bắt đầu, nhập riêng cho từng người, có thể âm (R3). */
  initialScore: number;
  /** Vòng đầu tiên người này được ghi điểm (đánh số từ 0). */
  joinedAtRound: number;
  /**
   * Vòng cuối cùng người này còn chơi; `null` nghĩa là vẫn đang chơi.
   *
   * Có thể bằng `-1`, nghĩa là cuối cùng người này không chơi vòng nào cả. Trạng
   * thái đó sinh ra khi trọng tài xoá đúng vòng duy nhất mà họ tham gia: họ vẫn
   * phải còn trong ván (vì còn điểm khởi đầu và có thể quay lại), nhưng không
   * còn vòng nào thuộc về họ.
   */
  leftAfterRound: number | null;
}

/**
 * Điểm ăn/thua của một vòng.
 *
 * `entries` khoá theo `playerId`. **Thiếu khoá khác với giá trị 0**: thiếu khoá
 * nghĩa là người đó không tham gia vòng này (hiển thị "—", không tính vào tổng),
 * còn 0 nghĩa là có chơi và hoà (R4).
 */
export interface Round {
  id: string;
  /** Số thứ tự vòng, đánh từ 0 và luôn liên tục sau khi xoá vòng. */
  index: number;
  entries: Record<string, number>;
  /** Ghi chú tuỳ ý của trọng tài, ví dụ "tới trắng". */
  note: string;
  createdAt: number;
}

/** Một ván chơi trọn vẹn — cũng là một bản ghi trong IndexedDB. */
export interface Game {
  id: string;
  /** Phiên bản cấu trúc dữ liệu, để nâng cấp bản ghi cũ về sau. */
  schemaVersion: number;
  /** Email người đăng nhập, hoặc `'guest'` khi dùng mà không đăng nhập (R1). */
  ownerKey: string;
  name: string;
  /** Bật thì tổng điểm mỗi vòng buộc phải bằng 0 (R2, R5). */
  zeroSum: boolean;
  /**
   * Mỗi lần bấm nút `−`/`+` thì điểm thay đổi bao nhiêu.
   *
   * Khác nhau theo trò chơi: tiến lên thường tính theo bội số 5, trò khác đếm
   * từng điểm một. Mặc định 1.
   */
  pointStep: number;
  /** Cách xác định hạng 1: điểm cao nhất hoặc điểm thấp nhất. */
  scoreOrder: ScoreOrder;
  /**
   * Người cầm cờ: khi zero-sum bật, đây là người cuối cùng bị dồn điểm. Điểm của
   * họ mỗi vòng luôn tự tính cho tổng về 0 và không nhập tay được. Bỏ trống hoặc
   * `null` là chưa có ai cầm cờ.
   */
  flagHolderId?: string | null;
  status: GameStatus;
  players: Player[];
  rounds: Round[];
  createdAt: number;
  updatedAt: number;
}

/**
 * Vòng điểm đang được nhập trên màn hình, chưa lưu.
 *
 * Khác `Round` ở chỗ giá trị có thể là `null` — ô nhập đang để trống. Phân biệt
 * được "chưa nhập" với "nhập số 0" là điều kiện để báo lỗi đúng chỗ.
 */
export interface RoundDraft {
  /** Vòng mới thì bằng `rounds.length`; sửa vòng cũ thì bằng `index` của vòng đó. */
  index: number;
  entries: Record<string, number | null>;
  note: string;
}

/** Lý do một vòng không lưu được. */
export type RoundIssueCode =
  /** Chưa ghi điểm cho ai. */
  | 'EMPTY_ROUND'
  /** Điểm không phải số nguyên hữu hạn. */
  | 'NOT_INTEGER'
  /** Ghi điểm cho người không có trong ván. */
  | 'UNKNOWN_PLAYER'
  /** Ghi điểm cho người chưa vào ván ở vòng này. */
  | 'NOT_YET_JOINED'
  /** Ghi điểm cho người đã rời ván trước vòng này. */
  | 'ALREADY_LEFT'
  /** Chế độ zero-sum đang bật mà tổng điểm vòng khác 0. */
  | 'NOT_ZERO_SUM';

export interface RoundIssue {
  code: RoundIssueCode;
  /** Thông báo tiếng Việt, dùng được trực tiếp trên giao diện. */
  message: string;
  /** Người chơi liên quan, để giao diện tô đỏ đúng dòng. */
  playerId?: string;
}

/** Kết quả tính điểm của một người chơi tại thời điểm hiện tại. */
export interface PlayerStanding {
  playerId: string;
  name: string;
  initialScore: number;
  /** Tổng điểm ăn/thua qua các vòng đã chơi. */
  delta: number;
  /** `initialScore + delta`. */
  total: number;
  /** Số vòng người này thực sự có ghi điểm. */
  roundsPlayed: number;
  /** Hạng tính từ 1; điểm bằng nhau thì đồng hạng. */
  rank: number;
}
