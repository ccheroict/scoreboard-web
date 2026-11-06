/**
 * Cách bảng xếp hạng hiển thị người bằng điểm.
 *
 * Luật đồng hạng nằm ở `scoring.ts` và được kiểm riêng; ở đây chỉ kiểm phần
 * trình bày: hạng trùng nhau không được hiện thành hai con số giống nhau xếp
 * liền, vì nhìn vào tưởng bảng bị trùng dòng ("có hai người số 8").
 */

import { describe, expect, it } from 'vitest';
import { mount } from '@vue/test-utils';
import StandingsList from '../../src/components/StandingsList.vue';
import { computeStandings, sortByRank } from '../../src/domain/scoring';
import type { Game } from '../../src/domain/types';
import { buildGame } from './helpers/gameBuilder';

function mountStandings(game: Game) {
  return mount(StandingsList, {
    props: { game, standings: sortByRank(computeStandings(game)) },
  });
}

/**
 * Con số (hoặc dấu) **nhìn thấy được** ở cột hạng, theo thứ tự trên màn hình.
 *
 * Dòng đồng hạng còn kèm một nhãn chỉ dành cho trình đọc màn hình; `text()` của
 * cả ô sẽ dính cả nhãn đó, nên khi có phần hiện hình riêng thì chỉ đọc phần ấy.
 */
function rankCells(game: Game): string[] {
  return mountStandings(game)
    .findAll('li')
    .map((row) => {
      const cell = row.findAll('span')[0]!;
      const visible = cell.find('[aria-hidden="true"]');
      return (visible.exists() ? visible.text() : cell.text()).trim();
    });
}

describe('StandingsList — cột hạng', () => {
  it('đánh số liên tục khi không ai bằng điểm', () => {
    const game = buildGame({
      players: [
        ['An', 0],
        ['Bình', 0],
        ['Chi', 0],
      ],
      rounds: [{ An: 5, Bình: -2, Chi: -3 }],
    });

    expect(rankCells(game)).toEqual(['1', '2', '3']);
  });

  it('chỉ dòng đầu của nhóm bằng điểm hiện số, dòng sau hiện dấu =', () => {
    const game = buildGame({
      players: [
        ['An', 0],
        ['Hiên', 0],
        ['Ánh', 0],
      ],
      // Hiên và Ánh cùng -3, nên cùng hạng 2.
      rounds: [{ An: 6, Hiên: -3, Ánh: -3 }],
    });

    expect(rankCells(game)).toEqual(['1', '2', '=']);
  });

  it('vẫn đọc được hạng thật của người đồng hạng bằng trình đọc màn hình', () => {
    const game = buildGame({
      players: [
        ['An', 0],
        ['Hiên', 0],
        ['Ánh', 0],
      ],
      rounds: [{ An: 6, Hiên: -3, Ánh: -3 }],
    });

    const lastRow = mountStandings(game).findAll('li').at(-1)!;
    expect(lastRow.find('.sr-only').text()).toBe('Đồng hạng 2');
  });

  it('gộp từng nhóm riêng khi có nhiều nhóm bằng điểm', () => {
    const game = buildGame({
      players: [
        ['An', 0],
        ['Bình', 0],
        ['Chi', 0],
        ['Dũng', 0],
      ],
      // An = Bình = +3, Chi = Dũng = -3 → hạng 1, 1, 3, 3.
      rounds: [{ An: 3, Bình: 3, Chi: -3, Dũng: -3 }],
    });

    expect(rankCells(game)).toEqual(['1', '=', '3', '=']);
  });
});
