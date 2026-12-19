/**
 * Các phép biến đổi trên một ván chơi.
 *
 * Mọi hàm ở đây trả về ván **mới** thay vì sửa ván cũ tại chỗ. Lý do thực dụng:
 * Vue theo dõi thay đổi theo tham chiếu, và một thao tác lưu thất bại giữa
 * đường sẽ không để lại ván nửa vời trên màn hình.
 *
 * `now` được truyền vào thay vì gọi `Date.now()` bên trong, để test không phụ
 * thuộc đồng hồ.
 */

import type { Game, Player, Round, RoundDraft, ScoreOrder } from './types';
import { newId } from './ids';
import { SCHEMA_VERSION } from './schema';
import { draftToEntries, participantsOf, reindexRounds } from './scoring';

/** Người chơi lúc lập ván: chỉ cần tên và điểm khởi đầu (R3). */
export interface NewPlayerInput {
  name: string;
  initialScore: number;
}

export interface NewGameInput {
  name: string;
  ownerKey: string;
  zeroSum: boolean;
  /** Bước tăng/giảm của nút `−`/`+`. Bỏ trống thì dùng `DEFAULT_POINT_STEP`. */
  pointStep?: number;
  /** Hạng 1 là điểm cao nhất hay thấp nhất. Bỏ trống thì điểm cao đứng trước. */
  scoreOrder?: ScoreOrder;
  players: NewPlayerInput[];
}

/** Các bước tăng/giảm cho chọn trong form lập ván. */
export const POINT_STEP_OPTIONS = [1, 5, 10, 25] as const;
export const DEFAULT_POINT_STEP = 1;
export const DEFAULT_SCORE_ORDER: ScoreOrder = 'high-to-low';

/** Giới hạn độ dài tên, chỉ để tên không phá vỡ giao diện trên màn hình nhỏ. */
export const MAX_NAME_LENGTH = 60;
export const MAX_PLAYER_NAME_LENGTH = 24;
/** Zero-sum cần tối thiểu hai người để có nghĩa, nên mọi ván cũng vậy. */
export const MIN_PLAYERS = 2;

/** So tên người chơi: không phân biệt chữ hoa/thường, nhưng giữ dấu. */
function normalizeName(name: string): string {
  return name.trim().toLocaleLowerCase('vi');
}

function makePlayer(input: NewPlayerInput, joinedAtRound: number): Player {
  return {
    id: newId(),
    name: input.name.trim(),
    initialScore: input.initialScore,
    joinedAtRound,
    leftAfterRound: null,
  };
}

/** Lập một ván mới, chưa có vòng nào. */
export function createGame(input: NewGameInput, now: number = Date.now()): Game {
  return {
    id: newId(),
    schemaVersion: SCHEMA_VERSION,
    ownerKey: input.ownerKey,
    name: input.name.trim(),
    zeroSum: input.zeroSum,
    pointStep: input.pointStep ?? DEFAULT_POINT_STEP,
    scoreOrder: input.scoreOrder ?? DEFAULT_SCORE_ORDER,
    status: 'active',
    players: input.players.map((p) => makePlayer(p, 0)),
    rounds: [],
    createdAt: now,
    updatedAt: now,
  };
}

/** Đổi tên ván. */
export function renameGame(game: Game, name: string, now: number = Date.now()): Game {
  return { ...game, name: name.trim(), updatedAt: now };
}

/**
 * Chốt ván.
 *
 * Chỉ đổi trạng thái, không khoá cứng dữ liệu: ván đã chốt mở lại được, vì
 * "kết thúc" ở đây là một lời tuyên bố của trọng tài, không phải một thao tác
 * không thể lùi. Bấm nhầm là chuyện thường, và mất quyền sửa một ván 20 vòng vì
 * một lần bấm nhầm thì không có cách nào cứu.
 */
export function finishGame(game: Game, now: number = Date.now()): Game {
  return { ...game, status: 'finished', updatedAt: now };
}

/** Mở lại ván đã chốt để chơi hoặc sửa tiếp. */
export function reopenGame(game: Game, now: number = Date.now()): Game {
  return { ...game, status: 'active', updatedAt: now };
}

/**
 * Vòng trống để bắt đầu nhập: mọi người tham gia đều có một ô chưa điền.
 *
 * Ô `null` chứ không phải `0` là chủ ý — màn hình nhập điểm cần phân biệt "chưa
 * nhập" với "được 0 điểm", và nút lưu chỉ mở khi đã có ai đó thực sự được ghi điểm.
 */
export function emptyDraftFor(game: Game, roundIndex: number): RoundDraft {
  const entries: Record<string, number | null> = {};
  for (const player of participantsOf(game, roundIndex)) {
    entries[player.id] = null;
  }
  return { index: roundIndex, entries, note: '' };
}

/**
 * Mở một vòng đã lưu ra để sửa.
 *
 * Người tham gia vòng đó nhưng không được ghi điểm sẽ có ô trống, nên khi sửa
 * vẫn thấy đủ mọi người thay vì chỉ những ai đã có số.
 */
export function draftFromRound(game: Game, round: Round): RoundDraft {
  const draft = emptyDraftFor(game, round.index);
  for (const [playerId, points] of Object.entries(round.entries)) {
    draft.entries[playerId] = points;
  }
  return { ...draft, note: round.note };
}

/**
 * Thêm vòng mới hoặc ghi đè vòng đã có.
 *
 * Khi sửa, `id` và `createdAt` của vòng cũ được giữ lại: đó vẫn là vòng ấy, chỉ
 * sửa điểm. Tạo id mới sẽ làm mọi tham chiếu (ví dụ đường dẫn đang mở) chỉ vào
 * một vòng không còn tồn tại.
 *
 * Không kiểm tra tính hợp lệ ở đây — đó là việc của `validateRound`, và màn hình
 * nhập điểm gọi nó liên tục trong lúc nhập chứ không chỉ lúc bấm lưu.
 */
export function upsertRound(game: Game, draft: RoundDraft, now: number = Date.now()): Game {
  const entries = draftToEntries(draft.entries);
  const existing = game.rounds.find((r) => r.index === draft.index);

  const round: Round = existing
    ? { ...existing, entries, note: draft.note }
    : {
        id: newId(),
        index: game.rounds.length,
        entries,
        note: draft.note,
        createdAt: now,
      };

  const rounds = existing
    ? game.rounds.map((r) => (r.index === draft.index ? round : r))
    : [...game.rounds, round];

  return { ...game, rounds, updatedAt: now };
}

/**
 * Xoá một vòng.
 *
 * Việc khó ở đây không phải là bỏ vòng đi, mà là **các mốc tham gia của người
 * chơi được đánh theo số thứ tự vòng**. Xoá vòng 1 trong một ván 5 vòng làm mọi
 * vòng sau tụt một bậc, nên mốc "Chi vào từ vòng 3" phải thành "vòng 2", nếu
 * không Chi sẽ bị coi là tham gia sai khoảng và các vòng của cô ấy bỗng thành
 * không hợp lệ.
 *
 * Tổng điểm thì không cần làm gì: nó được tính lại từ dữ liệu còn lại (N4).
 */
export function removeRound(game: Game, roundId: string, now: number = Date.now()): Game {
  const target = game.rounds.find((r) => r.id === roundId);
  if (!target) return game;

  const removedIndex = target.index;
  const rounds = reindexRounds(game.rounds.filter((r) => r.id !== roundId));

  const players = game.players.map((player) => {
    const joinedAtRound =
      player.joinedAtRound > removedIndex ? player.joinedAtRound - 1 : player.joinedAtRound;

    // `>=` chứ không phải `>`: nếu người này rời sau đúng vòng vừa bị xoá thì
    // vòng cuối của họ giờ là vòng trước đó. Khi đó giá trị có thể thành -1,
    // nghĩa là họ không còn vòng nào — đúng với thực tế.
    const leftAfterRound =
      player.leftAfterRound !== null && player.leftAfterRound >= removedIndex
        ? player.leftAfterRound - 1
        : player.leftAfterRound;

    return joinedAtRound === player.joinedAtRound && leftAfterRound === player.leftAfterRound
      ? player
      : { ...player, joinedAtRound, leftAfterRound };
  });

  return { ...game, players, rounds, updatedAt: now };
}

/**
 * Thêm người chơi vào ván đang dở (R7).
 *
 * Mốc tham gia là vòng *sắp* nhập, nên các vòng đã qua vẫn là của những người
 * cũ: điểm của người mới không bị cộng ngược vào quá khứ, và ràng buộc tổng
 * bằng 0 của các vòng cũ không bị phá.
 */
export function addPlayer(
  game: Game,
  input: NewPlayerInput,
  now: number = Date.now(),
): Game {
  const player = makePlayer(input, game.rounds.length);
  return { ...game, players: [...game.players, player], updatedAt: now };
}

/**
 * Cho một người rời ván.
 *
 * Vòng cuối của họ là vòng vừa chơi xong, nên họ không xuất hiện ở vòng kế tiếp
 * nhưng mọi điểm cũ và vị trí trong bảng vẫn giữ nguyên. Ván chưa có vòng nào
 * thì giá trị là -1, nghĩa là họ không chơi vòng nào cả.
 */
export function markPlayerLeft(game: Game, playerId: string, now: number = Date.now()): Game {
  const players = game.players.map((player) =>
    player.id === playerId ? { ...player, leftAfterRound: game.rounds.length - 1 } : player,
  );
  return { ...game, players, updatedAt: now };
}

/**
 * Chọn người cầm cờ, hoặc bỏ cờ bằng `null`.
 *
 * Chỉ ảnh hưởng các vòng nhập từ nay về sau: vòng đã lưu giữ nguyên điểm, vì
 * điểm của người cầm cờ được ghi như mọi điểm khác khi lưu vòng.
 */
export function setFlagHolder(
  game: Game,
  playerId: string | null,
  now: number = Date.now(),
): Game {
  if (playerId !== null && !game.players.some((p) => p.id === playerId)) return game;
  return { ...game, flagHolderId: playerId, updatedAt: now };
}
/**
 * Hoàn tác việc cho rời ván.
 *
 * Dành cho trường hợp bấm nhầm. Lưu ý giới hạn của mô hình: mỗi người chỉ có
 * **một** khoảng tham gia, nên không biểu diễn được "chơi vòng 1–2, nghỉ, chơi
 * lại từ vòng 5". Nếu đã có vòng trôi qua kể từ lúc rời, người này sẽ được coi
 * là có mặt trong những vòng đó — họ không có điểm ở đấy nên tổng không đổi, chỉ
 * là khi sửa các vòng ấy thì tên họ vẫn xuất hiện. Muốn tách bạch thì thêm họ
 * như một người chơi mới.
 */
export function rejoinPlayer(game: Game, playerId: string, now: number = Date.now()): Game {
  const players = game.players.map((player) =>
    player.id === playerId ? { ...player, leftAfterRound: null } : player,
  );
  return { ...game, players, updatedAt: now };
}

/**
 * Kiểm tra trước khi thêm người chơi giữa ván.
 *
 * @returns thông báo lỗi tiếng Việt, hoặc `null` khi hợp lệ
 */
export function validateNewPlayer(game: Game, input: NewPlayerInput): string | null {
  const name = input.name.trim();

  if (name.length === 0) return 'Hãy nhập tên người chơi.';
  if (name.length > MAX_PLAYER_NAME_LENGTH) {
    return `Tên người chơi không quá ${MAX_PLAYER_NAME_LENGTH} ký tự.`;
  }
  if (!Number.isInteger(input.initialScore)) return 'Điểm khởi đầu phải là số nguyên.';

  const clash = game.players.find((p) => normalizeName(p.name) === normalizeName(name));
  if (clash) {
    return `Đã có người tên "${clash.name}" trong ván. Thêm dấu phân biệt, ví dụ "${name} 2".`;
  }

  return null;
}

/** Một chỗ chưa hợp lệ trong form lập ván. */
export interface NewGameIssue {
  /** `name`, `pointStep`, `players`, hoặc `player` kèm `index`. */
  field: 'name' | 'pointStep' | 'players' | 'player';
  /** Vị trí người chơi trong danh sách, khi `field` là `player`. */
  index?: number;
  message: string;
}

/**
 * Kiểm tra form lập ván.
 *
 * Trả về mọi lỗi cùng lúc chứ không dừng ở lỗi đầu tiên: người dùng đang nhìn
 * cả một form trên màn hình nhỏ, bắt họ sửa từng lỗi rồi bấm lại là phí thao tác.
 */
export function validateNewGame(input: NewGameInput): NewGameIssue[] {
  const issues: NewGameIssue[] = [];

  const name = input.name.trim();
  if (name.length === 0) {
    issues.push({ field: 'name', message: 'Hãy đặt tên cho ván chơi.' });
  } else if (name.length > MAX_NAME_LENGTH) {
    issues.push({
      field: 'name',
      message: `Tên ván không quá ${MAX_NAME_LENGTH} ký tự.`,
    });
  }

  if (input.pointStep !== undefined) {
    if (!Number.isInteger(input.pointStep) || input.pointStep <= 0) {
      issues.push({
        field: 'pointStep',
        message: 'Bước tăng/giảm điểm phải là số nguyên lớn hơn 0.',
      });
    }
  }

  input.players.forEach((player, index) => {
    const playerName = player.name.trim();
    if (playerName.length === 0) {
      issues.push({
        field: 'player',
        index,
        message: `Người chơi thứ ${index + 1} chưa có tên.`,
      });
    } else if (playerName.length > MAX_PLAYER_NAME_LENGTH) {
      issues.push({
        field: 'player',
        index,
        message: `Tên người chơi không quá ${MAX_PLAYER_NAME_LENGTH} ký tự.`,
      });
    }

    if (!Number.isInteger(player.initialScore)) {
      issues.push({
        field: 'player',
        index,
        message: `Điểm khởi đầu của ${playerName || `người thứ ${index + 1}`} phải là số nguyên.`,
      });
    }
  });

  // Trùng tên được báo ở lần xuất hiện thứ hai, để người dùng sửa đúng dòng vừa
  // thêm chứ không phải dòng đã nhập từ trước.
  const seen = new Map<string, number>();
  input.players.forEach((player, index) => {
    const key = normalizeName(player.name);
    if (key.length === 0) return;
    if (seen.has(key)) {
      issues.push({
        field: 'player',
        index,
        message: `Đã có người tên "${player.name.trim()}" trong ván. Thêm dấu phân biệt, ví dụ "${player.name.trim()} 2".`,
      });
    } else {
      seen.set(key, index);
    }
  });

  const named = input.players.filter((p) => p.name.trim().length > 0).length;
  if (named < MIN_PLAYERS) {
    issues.push({
      field: 'players',
      message: `Cần ít nhất ${MIN_PLAYERS} người chơi.`,
    });
  }

  return issues;
}
