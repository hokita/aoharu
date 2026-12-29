import { highlightIndexOf } from '@aoharu/life-core';
import type Phaser from 'phaser';
import { formatMetres } from '../core/snow/metres';
import type { RankingView } from './gameRanking';
import { buildRankingRows, RankingList } from './rankingList';
import type { Sheet } from './sheet/sheet';
import { SURFACES } from './sheet/surface';
import { sheetText } from './sheet/text';
import { TYPE } from './typeScale';

export const SNOW_BOARD_LOOK = { format: formatMetres, empty: SURFACES.glass.mute } as const;

interface StatusLine {
  setText(text: string): unknown;
  setVisible(visible: boolean): unknown;
}

export function snowBoardView(list: RankingList, status: StatusLine): RankingView {
  list.placeholder();
  status.setVisible(false);
  return {
    render(entries, highlight) {
      const mine = highlightIndexOf(entries, highlight);
      status.setVisible(false);
      list.render(entries, mine < 0 ? null : mine);
      list.show();
    },
    status(text) {
      list.hide();
      status.setText(text);
      status.setVisible(true);
    },
  };
}

export interface SnowBoard {
  view: RankingView;
  texts: Phaser.GameObjects.Text[];
}

export function addSnowBoard(scene: Phaser.Scene, sheet: Sheet, rowYs: number[]): SnowBoard {
  const { left, right } = sheet.frame;
  const rows = buildRankingRows(scene, {
    left,
    right,
    rowY: (row) => rowYs[row],
    rows: rowYs.length,
    size: TYPE.body,
  });
  const status = sheetText(scene, left, rowYs[0], '', TYPE.body, SURFACES.glass.mute).setOrigin(
    0,
    0.5,
  );
  const texts = [...rows.names, ...rows.scores, status];
  sheet.container.add(texts);
  return {
    view: snowBoardView(new RankingList(rows.names, rows.scores, SNOW_BOARD_LOOK), status),
    texts,
  };
}
