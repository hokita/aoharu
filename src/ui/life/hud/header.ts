import { STAGE_NAMES } from '@aoharu/life-core';
import type Phaser from 'phaser';
import { WIDTH } from '../../../gameConfig';
import { repaintText } from '../../fontReady';
import { PLAYER_COLORS } from '../../playerColors';
import { drawDivider } from '../../sheet/shapes';
import { SURFACES } from '../../sheet/surface';
import { sheetText } from '../../sheet/text';
import { TYPE, type TypeStep } from '../../typeScale';
import {
  STAGE_TEXT_Y,
  TOP_BAR_HEIGHT,
  TURN_DOT_X,
  TURN_TEXT_WIDTH,
  TURN_TEXT_X,
  TURN_TEXT_Y,
} from '../layout';
import type { TurnBanner } from './hudView';

const NOTICE_SIZE = TYPE.label;
const FITTING_SIZES: TypeStep[] = [TYPE.label, TYPE.body, TYPE.caption];
const DOT_RADIUS = 6;
const GAME_NAME = '青春';

function stageCaption(title: string): string {
  return `${GAME_NAME} · ${title}`;
}

interface TurnText {
  readonly text: string;
  readonly width: number;
  setText(value: string): TurnText;
  setFontSize(size: number): TurnText;
}

export interface HeaderParts {
  stage: { setText(value: string): unknown };
  turn: TurnText;
  dot: { setFillStyle(color: number): unknown };
}

export class Header {
  constructor(private readonly parts: HeaderParts) {}

  showStage(title: string): void {
    this.parts.stage.setText(stageCaption(title));
  }

  showTurn(banner: TurnBanner, seat: number): void {
    this.parts.dot.setFillStyle(PLAYER_COLORS[seat]);
    const { turn } = this.parts;
    for (const size of FITTING_SIZES.filter((step) => step <= banner.size)) {
      turn.setFontSize(size);
      repaintText(turn, banner.text);
      if (turn.width <= TURN_TEXT_WIDTH) return;
    }
  }

  notice(text: string): void {
    this.parts.turn.setFontSize(NOTICE_SIZE).setText(text);
  }
}

export function buildHeader(scene: Phaser.Scene): Header {
  const { fill, ink, mute } = SURFACES.paper;
  scene.add.rectangle(0, 0, WIDTH, TOP_BAR_HEIGHT, fill).setOrigin(0, 0);
  drawDivider(scene.add.graphics(), { left: 0, right: WIDTH, y: TOP_BAR_HEIGHT }, 'paper');
  const dot = scene.add.circle(TURN_DOT_X, TURN_TEXT_Y, DOT_RADIUS, PLAYER_COLORS[0]);
  const turn = sheetText(scene, TURN_TEXT_X, TURN_TEXT_Y, '', TYPE.label, ink).setOrigin(0, 0.5);
  const stage = sheetText(
    scene,
    TURN_TEXT_X,
    STAGE_TEXT_Y,
    stageCaption(STAGE_NAMES[0]),
    TYPE.caption,
    mute,
  ).setOrigin(0, 0.5);
  return new Header({ stage, turn, dot });
}
