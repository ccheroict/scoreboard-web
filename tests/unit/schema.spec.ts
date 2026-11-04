/**
 * Đường đọc dữ liệu: kiểm hình dạng và chuẩn hoá.
 *
 * Yêu cầu bao trùm: một bản ghi hỏng phải dẫn tới thông báo tiếng Việt nói rõ
 * chỗ sai, chứ không được làm app trắng màn hình.
 */

import { describe, it, expect } from 'vitest';
import { GameDataError, SCHEMA_VERSION, normalizeGame, parseGame } from '../../src/domain/schema';
import { createGame } from '../../src/domain/gameOps';
import { buildGame, playerId } from './helpers/gameBuilder';

describe('parseGame — bản ghi hợp lệ', () => {
  it('đọc được ván do chính app tạo ra', () => {
    const game = createGame(
      {
        name: 'Tiến lên tối thứ 6',
        ownerKey: 'guest',
        zeroSum: true,
        moneyPerPoint: 1000,
        players: [
          { name: 'An', initialScore: 0 },
          { name: 'Bình', initialScore: 0 },
        ],
      },
      1_700_000_000_000,
    );

    expect(parseGame(structuredClone(game))).toEqual(game);
  });

  it('đọc được ván không quy đổi tiền', () => {
    const game = buildGame({ players: [['An', 0], ['Bình', 0]], moneyPerPoint: null });

    expect(parseGame(structuredClone(game)).moneyPerPoint).toBeNull();
  });

  it('ván lưu trước khi có tuỳ chọn bước điểm vẫn đọc được, nhận bước mặc định 1', () => {
    // Mô phỏng bản ghi cũ: không có trường `pointStep` nào cả.
    const old = buildGame({ players: [['An', 0], ['Bình', 0]] }) as unknown as Record<
      string,
      unknown
    >;
    delete old.pointStep;

    expect(parseGame(old).pointStep).toBe(1);
  });

  it('ván lưu trước khi có tuỳ chọn cách xếp hạng vẫn đọc được, mặc định điểm cao trước', () => {
    const old = buildGame({ players: [['An', 0], ['Bình', 0]] }) as unknown as Record<
      string,
      unknown
    >;
    delete old.scoreOrder;

    expect(parseGame(old).scoreOrder).toBe('high-to-low');
  });

  it('cách xếp hạng không hợp lệ: từ chối dữ liệu', () => {
    const game = buildGame({ players: [['An', 0], ['Bình', 0]] }) as unknown as Record<
      string,
      unknown
    >;
    game.scoreOrder = 'xếp-ngẫu-nhiên';

    expect(() => parseGame(game)).toThrow(GameDataError);
  });

  it('bước điểm bằng 0 hoặc âm: từ chối', () => {
    const zero = buildGame({ players: [['An', 0]], pointStep: 0 });
    const negative = buildGame({ players: [['An', 0]], pointStep: -5 });

    expect(() => parseGame(zero)).toThrow(GameDataError);
    expect(() => parseGame(negative)).toThrow(GameDataError);
  });

  it('bước điểm thập phân: từ chối', () => {
    expect(() => parseGame(buildGame({ players: [['An', 0]], pointStep: 2.5 }))).toThrow(
      GameDataError,
    );
  });
});

describe('parseGame — bản ghi hỏng', () => {
  it('thiếu trường bắt buộc: báo lỗi nêu tên trường', () => {
    const game = buildGame({ players: [['An', 0]] }) as unknown as Record<string, unknown>;
    delete game.name;

    expect(() => parseGame(game)).toThrow(GameDataError);
    expect(() => parseGame(game)).toThrow(/name/u);
  });

  it('điểm khởi đầu là chuỗi: báo lỗi chỉ đúng vị trí', () => {
    const game = buildGame({ players: [['An', 0]] });
    (game.players[0] as unknown as Record<string, unknown>).initialScore = 'mười';

    expect(() => parseGame(game)).toThrow(/players\.0\.initialScore/u);
  });

  it('hai người chơi trùng mã: từ chối vì không biết điểm của ai', () => {
    const game = buildGame({ players: [['An', 0], ['Bình', 0]] });
    game.players[1]!.id = game.players[0]!.id;

    expect(() => parseGame(game)).toThrow(/cùng một mã/u);
  });

  it('vòng ghi điểm cho người không có trong ván: từ chối', () => {
    const game = buildGame({ players: [['An', 0], ['Bình', 0]], rounds: [{ An: -10, Bình: 10 }] });
    game.rounds[0]!.entries['p:KhôngTồnTại'] = 5;

    expect(() => parseGame(game)).toThrow(/không tồn tại/u);
  });

  it('mệnh giá tiền bằng 0 hoặc âm: từ chối (không quy đổi phải là null)', () => {
    const zero = buildGame({ players: [['An', 0]], moneyPerPoint: 0 });
    const negative = buildGame({ players: [['An', 0]], moneyPerPoint: -1000 });

    expect(() => parseGame(zero)).toThrow(GameDataError);
    expect(() => parseGame(negative)).toThrow(GameDataError);
  });

  it('điểm có phần thập phân: từ chối', () => {
    const game = buildGame({ players: [['An', 0], ['Bình', 0]], rounds: [{ An: -10.5, Bình: 10.5 }] });

    expect(() => parseGame(game)).toThrow(GameDataError);
  });

  it('bản ghi của phiên bản app mới hơn: từ chối và bảo người dùng cập nhật', () => {
    const game = buildGame({ players: [['An', 0]] });
    game.schemaVersion = SCHEMA_VERSION + 1;

    expect(() => parseGame(game)).toThrow(/cập nhật app/u);
  });

  it('không phải đối tượng: từ chối thay vì để lỗi lan ra ngoài', () => {
    expect(() => parseGame(null)).toThrow(GameDataError);
    expect(() => parseGame('xin chào')).toThrow(GameDataError);
  });
});

describe('normalizeGame — sửa lệch lạc vô hại', () => {
  it('đánh lại số vòng khi bị hở sau một lần xoá', () => {
    const game = buildGame({
      players: [['An', 0], ['Bình', 0]],
      rounds: [{ An: 1, Bình: -1 }, { An: 2, Bình: -2 }, { An: 3, Bình: -3 }],
    });
    game.rounds.splice(1, 1); // còn vòng index 0 và 2

    const normalized = normalizeGame(game);

    expect(normalized.rounds.map((r) => r.index)).toEqual([0, 1]);
    expect(normalized.rounds[1]!.entries[playerId('An')]).toBe(3);
  });

  it('sắp lại vòng bị lưu sai thứ tự', () => {
    const game = buildGame({
      players: [['An', 0], ['Bình', 0]],
      rounds: [{ An: 1, Bình: -1 }, { An: 2, Bình: -2 }],
    });
    game.rounds.reverse();

    expect(normalizeGame(game).rounds.map((r) => r.entries[playerId('An')])).toEqual([1, 2]);
  });

  it('ván đã chuẩn thì trả về đúng đối tượng cũ, không tạo bản sao vô ích', () => {
    const game = buildGame({ players: [['An', 0]], rounds: [{ An: 0 }] });

    expect(normalizeGame(game)).toBe(game);
  });
});
