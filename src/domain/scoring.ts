/**
 * Luật tính điểm.
 *
 * Toàn bộ file này là hàm thuần: không đọc DOM, không chạm IndexedDB, không
 * dùng thời gian hiện tại. Đó là lý do luật chơi có thể được kiểm tra bằng test
 * nhanh và bằng property-based test (N5), và cũng là lý do mọi con số trên giao
 * diện đều được tính lại từ dữ liệu gốc thay vì lưu sẵn (N4).
 */

import type {
  Game,
  Player,
  PlayerStanding,
  Round,
  RoundDraft,
  RoundIssue,
} from './types';
import { formatPoints } from './money';

/** Ô điểm đang nhập: có số, hoặc để trống. */
type DraftEntries = Record<string, number | null | undefined>;

/**
 * Tổng điểm của một vòng. Ô để trống bị bỏ qua, vì "chưa nhập" không phải là 0.
 */
export function roundSum(entries: DraftEntries): number {
  let sum = 0;
  for (const value of Object.values(entries)) {
    if (value === null || value === undefined) continue;
    sum += value;
  }
  return sum;
}

/**
 * Số điểm cần cộng thêm để tổng vòng về 0.
 *
 * Đây là con số màn hình nhập điểm hiện liên tục ("còn thiếu"), nên nó mang dấu
 * của số cần thêm: tổng đang `+15` thì trả về `-15`.
 */
export function remainingToZero(entries: DraftEntries): number {
  const sum = roundSum(entries);
  // `-0` là số âm trong JavaScript và sẽ lan ra tới giao diện ("còn thiếu -0")
  // cũng như vào dữ liệu lưu, nên quy về 0 ngay tại đây.
  return sum === 0 ? 0 : -sum;
}

/** Người này có mặt ở vòng thứ `roundIndex` hay không. */
export function playsInRound(player: Player, roundIndex: number): boolean {
  if (roundIndex < player.joinedAtRound) return false;
  if (player.leftAfterRound !== null && roundIndex > player.leftAfterRound) return false;
  return true;
}

/** Đã rời ván hay chưa, xét ở vòng kế tiếp của ván. */
export function hasLeft(player: Player, nextRound: number): boolean {
  return player.leftAfterRound !== null && player.leftAfterRound < nextRound;
}

/**
 * Những người được ghi điểm ở một vòng, giữ đúng thứ tự trong ván.
 *
 * Màn hình nhập điểm dựng danh sách dòng từ hàm này, nên người chưa vào ván và
 * người đã rời không bao giờ xuất hiện để trọng tài bấm nhầm.
 */
export function participantsOf(game: Game, roundIndex: number): Player[] {
  return game.players.filter((p) => playsInRound(p, roundIndex));
}

/** Số thứ tự của vòng tiếp theo sẽ được nhập. */
export function nextRoundIndex(game: Game): number {
  return game.rounds.length;
}

/**
 * Tổng điểm, số vòng đã chơi và hạng của từng người.
 *
 * Trả về theo đúng thứ tự người chơi trong ván (không phải theo hạng), để bảng
 * chi tiết giữ nguyên trật tự cột giữa các lần vẽ lại; phần xếp hạng dùng
 * `rank` hoặc tự sắp xếp.
 *
 * Mọi điểm đã ghi đều được cộng, kể cả nếu bản ghi nằm ngoài khoảng tham gia
 * của người đó (chuyện chỉ xảy ra với dữ liệu import từ ngoài). Cộng tất cả là
 * có chủ ý: con số tổng luôn khớp với các ô mà trọng tài nhìn thấy trong bảng,
 * thay vì âm thầm bỏ bớt một ô rồi không ai hiểu vì sao lệch.
 */
export function computeStandings(game: Game): PlayerStanding[] {
  const base = game.players.map((player) => {
    let delta = 0;
    let roundsPlayed = 0;

    for (const round of game.rounds) {
      const points = round.entries[player.id];
      if (points === undefined) continue;
      delta += points;
      roundsPlayed += 1;
    }

    return {
      playerId: player.id,
      name: player.name,
      initialScore: player.initialScore,
      delta,
      total: player.initialScore + delta,
      roundsPlayed,
      rank: 0,
    } satisfies PlayerStanding;
  });

  assignRanks(base, game.scoreOrder);
  return base;
}

/**
 * Gán hạng tại chỗ theo chiều xếp hạng của ván.
 *
 * Dùng cách xếp hạng thi đấu tiêu chuẩn: hai người bằng điểm cùng hạng 1 thì
 * người kế tiếp là hạng 3, không phải hạng 2. Chiều chỉ quyết định điểm lớn hay
 * nhỏ đứng trước; cách xử lý đồng hạng giống nhau ở cả hai chế độ.
 */
function assignRanks(standings: PlayerStanding[], scoreOrder: Game['scoreOrder']): void {
  const direction = scoreOrder === 'high-to-low' ? -1 : 1;
  const ordered = [...standings].sort((a, b) => direction * (a.total - b.total));

  let previousTotal: number | null = null;
  let previousRank = 0;

  ordered.forEach((standing, position) => {
    const rank = previousTotal !== null && standing.total === previousTotal ? previousRank : position + 1;
    standing.rank = rank;
    previousTotal = standing.total;
    previousRank = rank;
  });
}

/**
 * Dồn toàn bộ phần lệch vào một người, để tổng vòng về 0.
 *
 * Đây là thao tác thật của trọng tài: ghi điểm cho những người thắng rồi "phần
 * còn lại là của người thua". Làm bằng tay trên điện thoại nghĩa là cộng nhẩm
 * ba bốn số âm — chỗ dễ sai nhất của cả quy trình.
 *
 * Trả về bản sao; điểm cũ của người nhận (nếu có) bị thay, không cộng dồn.
 */
export function balanceOnto(entries: DraftEntries, playerId: string): Record<string, number | null> {
  // Chuẩn hoá `undefined` thành `null` khi sao chép: hai giá trị này cùng nghĩa
  // "ô trống", nhưng vòng đang nhập chỉ dùng `null`, nên giữ đúng một dạng.
  const result: Record<string, number | null> = {};
  for (const [id, value] of Object.entries(entries)) {
    result[id] = value ?? null;
  }

  const others = { ...result };
  delete others[playerId];
  result[playerId] = remainingToZero(others);

  return result;
}

/**
 * Người cầm cờ của một vòng, hoặc `null` nếu vòng đó không có.
 *
 * Chỉ có nghĩa khi zero-sum bật (cầm cờ là người nhận phần dồn cuối cùng), và
 * chỉ khi người đó có mặt ở vòng này: người đã rời ván hoặc chưa vào ván thì
 * không thể nhận điểm, nên vòng đó quay về nhập bình thường.
 */
export function flagHolderOf(game: Game, roundIndex: number): string | null {
  const holderId = game.flagHolderId;
  if (!game.zeroSum || !holderId) return null;
  return participantsOf(game, roundIndex).some((p) => p.id === holderId) ? holderId : null;
}
/**
 * Điền điểm của người cầm cờ cho tổng vòng về 0.
 *
 * Khi chưa ai khác có điểm thì ô của người cầm cờ để trống: nếu điền 0 thì vòng
 * chưa nhập gì sẽ bị coi là đã có người ghi điểm. Trả về bản sao.
 */
export function applyFlagHolder(
  entries: DraftEntries,
  holderId: string | null,
): Record<string, number | null> {
  const result: Record<string, number | null> = {};
  for (const [id, value] of Object.entries(entries)) {
    result[id] = value ?? null;
  }
  if (holderId === null) return result;
  const others = { ...result };
  delete others[holderId];
  const anyFilled = Object.values(others).some((value) => value !== null);
  result[holderId] = anyFilled ? remainingToZero(others) : null;
  return result;
}
/**
 * Tăng hoặc giảm một ô điểm theo bước đã chọn.
 *
 * Ô đang trống được coi là 0, nên bấm `+5` ở ô trống ra `+5` chứ không phải
 * không có gì — đó là cách dùng chính của nút này: ghi điểm mà không cần mở bàn
 * phím.
 */
export function applyStep(current: number | null | undefined, delta: number): number {
  const next = (current ?? 0) + delta;
  // Chuẩn hoá -0 như ở `remainingToZero`: nó là số âm trong JavaScript và sẽ
  // hiện ra giao diện thành "-0".
  return next === 0 ? 0 : next;
}

/**
 * Sắp xếp một bản sao theo hạng, để dựng bảng xếp hạng.
 *
 * Người đồng hạng giữ thứ tự được thêm vào ván. `standings` từ
 * `computeStandings` đã theo đúng thứ tự `game.players`, nên vị trí ban đầu
 * chính là thứ tự tham gia; ghi rõ vị trí làm khoá phụ thay vì dựa vào việc
 * `Array.prototype.sort` ổn định.
 */
export function sortByRank(standings: PlayerStanding[]): PlayerStanding[] {
  return standings
    .map((standing, order) => ({ standing, order }))
    .sort((a, b) => a.standing.rank - b.standing.rank || a.order - b.order)
    .map(({ standing }) => standing);
}

/**
 * Bỏ các ô để trống, giữ lại số 0.
 *
 * Đây là bước chuyển vòng đang nhập thành vòng sẽ lưu: ô trống biến mất khỏi
 * bản ghi (người đó không tham gia), còn số 0 được giữ (có chơi và hoà).
 */
export function draftToEntries(entries: DraftEntries): Record<string, number> {
  const result: Record<string, number> = {};
  for (const [playerId, value] of Object.entries(entries)) {
    if (value === null || value === undefined) continue;
    result[playerId] = value;
  }
  return result;
}

/**
 * Kiểm tra một vòng trước khi cho lưu.
 *
 * Trả về danh sách rỗng khi vòng hợp lệ. Thông báo đã là tiếng Việt hoàn chỉnh
 * để giao diện hiện trực tiếp, không phải tra bảng mã lỗi.
 *
 * Thứ tự kiểm tra có chủ đích: lỗi ở từng ô điểm được báo trước, và nếu có lỗi
 * như vậy thì **không** kiểm tra tổng bằng 0 nữa — khi một ô đang là `1.5` hay
 * `NaN` thì con số "còn thiếu" chẳng nói lên điều gì, hiện nó ra chỉ làm trọng
 * tài sửa sai chỗ.
 */
export function validateRound(game: Game, draft: RoundDraft): RoundIssue[] {
  const issues: RoundIssue[] = [];
  const playersById = new Map(game.players.map((p) => [p.id, p]));

  for (const [playerId, value] of Object.entries(draft.entries)) {
    if (value === null || value === undefined) continue;

    const player = playersById.get(playerId);
    if (!player) {
      issues.push({
        code: 'UNKNOWN_PLAYER',
        playerId,
        message: `Vòng này có điểm ghi cho một người không thuộc ván (mã ${playerId}).`,
      });
      continue;
    }

    if (!Number.isInteger(value)) {
      issues.push({
        code: 'NOT_INTEGER',
        playerId,
        message: `Điểm của ${player.name} phải là số nguyên.`,
      });
      continue;
    }

    if (draft.index < player.joinedAtRound) {
      issues.push({
        code: 'NOT_YET_JOINED',
        playerId,
        message: `${player.name} chỉ tham gia từ vòng ${player.joinedAtRound + 1}, không ghi điểm ở vòng ${draft.index + 1} được.`,
      });
      continue;
    }

    if (player.leftAfterRound !== null && draft.index > player.leftAfterRound) {
      issues.push({
        code: 'ALREADY_LEFT',
        playerId,
        message: `${player.name} đã rời ván sau vòng ${player.leftAfterRound + 1}, không ghi điểm ở vòng ${draft.index + 1} được.`,
      });
      continue;
    }
  }

  const filled = draftToEntries(draft.entries);
  if (Object.keys(filled).length === 0) {
    issues.push({
      code: 'EMPTY_ROUND',
      message: 'Chưa ghi điểm cho ai trong vòng này.',
    });
  }

  if (issues.length === 0 && game.zeroSum) {
    const sum = roundSum(filled);
    if (sum !== 0) {
      issues.push({
        code: 'NOT_ZERO_SUM',
        message: `Tổng điểm vòng này là ${formatPoints(sum)}, cần thêm ${formatPoints(-sum)} nữa cho đủ 0.`,
      });
    }
  }

  return issues;
}

/** Vòng có lưu được hay không. */
export function isRoundValid(game: Game, draft: RoundDraft): boolean {
  return validateRound(game, draft).length === 0;
}

/**
 * Đánh lại số thứ tự vòng cho liên tục từ 0.
 *
 * Gọi sau khi xoá một vòng ở giữa. Trả về mảng mới, không sửa mảng truyền vào —
 * đang có thể là mảng của ván trong store, sửa tại chỗ sẽ làm giao diện nhảy số
 * trước khi dữ liệu kịp lưu.
 */
export function reindexRounds(rounds: Round[]): Round[] {
  return rounds.map((round, index) => (round.index === index ? round : { ...round, index }));
}
