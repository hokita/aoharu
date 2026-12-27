import { STAGE_NAMES } from '@aoharu/life-core';
import type Phaser from 'phaser';
import { WIDTH } from '../../../gameConfig';
import { repaintText } from '../../fontReady';
import { FEET_UNITS, HEAD_CENTER_UNITS, PAWN_HEIGHT, PAWN_SCALE } from '../../lifeLayout';
import { ensureRoundedRect, PAWN_TEXTURES } from '../../lifeTextures';
import { PLAYER_COLORS } from '../../playerColors';
import { px, TYPE } from '../../typeScale';
import { PANEL_FILL, TEXT_STYLE } from '../panelStyle';
import type { TurnBanner } from './hudView';

const NOTICE_SIZE = TYPE.label;
const WORDMARK_X = 20;
const WORDMARK_Y = 30;
const STAGE_BANNER_Y = 66;
const STAGE_BANNER_WIDTH = 200;
const STAGE_BANNER_HEIGHT = 32;
const STAGE_UNDERLINE_HEIGHT = 4;
const STAGE_UNDERLINE_FILL = 0xef6f8e;
const TURN_BANNER_Y = 122;
const TURN_BANNER_WIDTH = 260;
const TURN_BANNER_HEIGHT = 56;
const PORTRAIT_RADIUS = 19;
const PORTRAIT_X = WIDTH / 2 - TURN_BANNER_WIDTH / 2 + 16 + PORTRAIT_RADIUS;
const PORTRAIT_Y = TURN_BANNER_Y;
const PORTRAIT_SCALE = 1.4;
const PORTRAIT_RING_WIDTH = 3;
const PORTRAIT_ORIGIN_Y =
  (PAWN_HEIGHT - FEET_UNITS * PAWN_SCALE - HEAD_CENTER_UNITS * PAWN_SCALE) / PAWN_HEIGHT;
const TURN_TEXT_X =
  (PORTRAIT_X + PORTRAIT_RADIUS + 12 + (WIDTH / 2 + TURN_BANNER_WIDTH / 2 - 16)) / 2;

interface TurnText {
  readonly text: string;
  setText(value: string): TurnText;
  setFontSize(size: number): TurnText;
}

export interface HeaderParts {
  stage: { setText(value: string): unknown };
  turn: TurnText;
  portrait: { setTexture(key: string): unknown };
  ring: { setStrokeStyle(width: number, color: number): unknown };
}

export class Header {
  constructor(private readonly parts: HeaderParts) {}

  showStage(title: string): void {
    this.parts.stage.setText(title);
  }

  showTurn(banner: TurnBanner, seat: number): void {
    this.parts.portrait.setTexture(PAWN_TEXTURES[seat]);
    this.parts.ring.setStrokeStyle(PORTRAIT_RING_WIDTH, PLAYER_COLORS[seat]);
    this.parts.turn.setFontSize(banner.size);
    repaintText(this.parts.turn, banner.text);
  }

  notice(text: string): void {
    this.parts.turn.setFontSize(NOTICE_SIZE).setText(text);
  }
}

function banner(
  scene: Phaser.Scene,
  key: string,
  y: number,
  width: number,
  height: number,
  radius: number,
) {
  const texture = ensureRoundedRect(scene, key, width, height, radius, {
    fill: PANEL_FILL,
  });
  scene.add.image(WIDTH / 2, y, texture);
}

function buildStageBanner(scene: Phaser.Scene) {
  scene.add.rectangle(
    WIDTH / 2,
    STAGE_BANNER_Y + STAGE_BANNER_HEIGHT / 2,
    STAGE_BANNER_WIDTH,
    STAGE_UNDERLINE_HEIGHT,
    STAGE_UNDERLINE_FILL,
  );
  banner(
    scene,
    'life-header-stage-banner',
    STAGE_BANNER_Y,
    STAGE_BANNER_WIDTH,
    STAGE_BANNER_HEIGHT,
    10,
  );
  return scene.add
    .text(WIDTH / 2, STAGE_BANNER_Y, STAGE_NAMES[0], { ...TEXT_STYLE, fontSize: px(TYPE.body) })
    .setOrigin(0.5);
}

function buildPortrait(scene: Phaser.Scene) {
  const portrait = scene.add
    .image(PORTRAIT_X, PORTRAIT_Y, PAWN_TEXTURES[0])
    .setOrigin(0.5, PORTRAIT_ORIGIN_Y)
    .setScale(PORTRAIT_SCALE);
  const mask = scene.make.graphics({}, false);
  mask.fillStyle(0xffffff);
  mask.fillCircle(PORTRAIT_X, PORTRAIT_Y, PORTRAIT_RADIUS);
  portrait.enableFilters().filters?.external.addMask(mask);
  portrait.once('destroy', () => mask.destroy());
  const ring = scene.add.circle(PORTRAIT_X, PORTRAIT_Y, PORTRAIT_RADIUS + PORTRAIT_RING_WIDTH / 2);
  ring.setStrokeStyle(PORTRAIT_RING_WIDTH, PLAYER_COLORS[0]);
  return { portrait, ring };
}

export function buildHeader(scene: Phaser.Scene): Header {
  scene.add
    .text(WORDMARK_X, WORDMARK_Y, '青春', {
      ...TEXT_STYLE,
      fontSize: px(TYPE.title),
      fontStyle: 'bold',
    })
    .setOrigin(0, 0.5);
  const stage = buildStageBanner(scene);
  banner(
    scene,
    'life-header-turn-banner',
    TURN_BANNER_Y,
    TURN_BANNER_WIDTH,
    TURN_BANNER_HEIGHT,
    14,
  );
  const { portrait, ring } = buildPortrait(scene);
  const turn = scene.add
    .text(TURN_TEXT_X, TURN_BANNER_Y, '', {
      ...TEXT_STYLE,
      fontSize: px(TYPE.label),
      align: 'center',
    })
    .setOrigin(0.5);
  return new Header({ stage, turn, portrait, ring });
}
