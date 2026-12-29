import type Phaser from 'phaser';
import { BACK_LABEL, type Screen, type ScreenAction } from '../core/snow/screens';
import type { RankingView } from './gameRanking';
import { addBackLink, addButton, addHeading } from './sheet/controls';
import { buildSheet } from './sheet/sheet';
import { SURFACES } from './sheet/surface';
import { sheetText } from './sheet/text';
import { addSnowBoard } from './snowBoard';
import { snowSheetLayout } from './snowSheetLayout';
import { TYPE } from './typeScale';

export interface SnowSheet {
  container: Phaser.GameObjects.Container;
  texts: Phaser.GameObjects.Text[];
  board: RankingView | null;
}

export function buildSnowSheet(
  scene: Phaser.Scene,
  screen: Screen,
  act: (action: ScreenAction) => void,
): SnowSheet {
  const layout = snowSheetLayout(screen);
  const sheet = buildSheet(scene, layout.top, 'glass');
  const texts = [addHeading(scene, sheet, layout.headingY, screen.heading)];
  if (layout.backY !== null) {
    texts.push(addBackLink(scene, sheet, layout.backY, BACK_LABEL, () => act('menu')).label);
  }
  screen.lines.forEach((line, i) => {
    const text = sheetText(
      scene,
      sheet.frame.left,
      layout.lineYs[i],
      line,
      TYPE.body,
      SURFACES.glass.mute,
    );
    sheet.container.add(text);
    texts.push(text);
  });
  const buttons = [
    { spec: screen.primary, y: layout.primaryY, kind: 'primary' as const },
    { spec: screen.text, y: layout.textY, kind: 'text' as const },
  ];
  for (const { spec, y, kind } of buttons) {
    if (spec === undefined || y === null) continue;
    texts.push(
      addButton(scene, sheet, { y, label: spec.label, kind, onTap: () => act(spec.action) }).label,
    );
  }
  const board = screen.board ? addSnowBoard(scene, sheet, layout.boardYs) : null;
  return {
    container: sheet.container,
    texts: board === null ? texts : [...texts, ...board.texts],
    board: board?.view ?? null,
  };
}
