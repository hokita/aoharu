import type { LifeState } from '@aoharu/life-core';
import { GOAL_INDEX, SEAT_COUNT, type Square, STAGE_LENGTH, STAGES } from '@aoharu/life-core';
import type Phaser from 'phaser';
import { drawBackdrop } from '../../lifeBackdrop';
import { ACCENT } from '../../lifeChrome';
import { PAWN_ORIGIN_X, PAWN_ORIGIN_Y, tileAngle, tileCenter, tokenCenter } from '../../lifeLayout';
import { PAWN_TEXTURES, YOU_RING_ENDPOINT_SCALE, YOU_RING_TEXTURES } from '../../lifeTextures';
import { px, TYPE } from '../../typeScale';
import { Ambience } from '../ambience';
import { TEXT_STYLE } from '../panelStyle';
import { ambientEmitter } from '../particles';
import { tileLook } from './tiles';

const ICON_SIZE = 28;
const LABEL_WRAP = 64;
const RING_DEPTH = 9;
const TOKEN_DEPTH = 10;
const YOU_RING_DIM = 0.45;
const YOU_RING_PULSE = 780;
const RIBBON_WIDTH = 54;
const RIBBON_ALPHA = 0.38;
const GOAL_GLOW_RADIUS = 52;

interface Layer<Piece> {
  removeAll(destroy: boolean): unknown;
  add(child: Piece): unknown;
}

interface Chip {
  setRotation(angle: number): this;
  setDisplaySize(width: number, height: number): this;
  setTint(tint: number): this;
}

type LabelStyle = Phaser.Types.GameObjects.Text.TextStyle;

interface TileFactory<Piece> {
  image(x: number, y: number, key: string): Piece & Chip;
  text(x: number, y: number, text: string, style: LabelStyle): { setOrigin(origin: number): Piece };
}

interface Placeable {
  setTexture(key: string): this;
  setPosition(x: number, y: number): this;
  setVisible(visible: boolean): this;
}

interface Ring extends Placeable {
  setRotation(angle: number): this;
  setScale(scale: number): this;
}

interface BoardParts<Piece, Token, YouRing> {
  backdrop: Layer<Piece>;
  tiles: Layer<Piece>;
  tokens: Token[];
  ring: YouRing;
  ambience: { show(stage: number): void };
}

interface BoardPainter<Piece> {
  add: TileFactory<Piece>;
  backdrop(stage: number): Piece;
}

export class Board<Piece, Token extends Placeable, YouRing extends Ring> {
  readonly tokens: Token[];
  readonly ring: YouRing;
  private drawn = -1;

  constructor(
    private readonly parts: BoardParts<Piece, Token, YouRing>,
    private readonly painter: BoardPainter<Piece>,
    private readonly seatOf: (player: number) => number,
  ) {
    this.tokens = parts.tokens;
    this.ring = parts.ring;
  }

  get stage(): number {
    return this.drawn;
  }

  paint(stage: number): void {
    if (this.drawn === stage) return;
    this.drawn = stage;
    const { backdrop, tiles } = this.parts;
    backdrop.removeAll(true);
    backdrop.add(this.painter.backdrop(stage));
    tiles.removeAll(true);
    STAGES[stage].board.forEach((square, index) => {
      for (const piece of this.drawTile(square, index)) tiles.add(piece);
    });
    this.parts.ambience.show(stage);
  }

  placeTokens(state: LifeState, me: number | null): void {
    state.players.forEach((player, index) => {
      const { x, y } = tokenCenter(player.position, index);
      this.tokens[index]
        .setTexture(PAWN_TEXTURES[this.seatOf(index)])
        .setPosition(x, y)
        .setVisible(true);
    });
    for (let index = state.players.length; index < SEAT_COUNT; index++) {
      this.tokens[index].setVisible(false);
    }
    const seated = me !== null && me < state.players.length;
    this.showYouRing(seated ? state.players[me].position : null, me);
  }

  showYouRing(square: number | null, me: number | null): void {
    if (square === null || me === null) {
      this.ring.setVisible(false);
      return;
    }
    const { x, y } = tileCenter(square);
    const endpoint = square === 0 || square === GOAL_INDEX;
    this.ring
      .setPosition(x, y)
      .setRotation(tileAngle(square))
      .setScale(endpoint ? YOU_RING_ENDPOINT_SCALE : 1)
      .setTexture(YOU_RING_TEXTURES[this.seatOf(me)])
      .setVisible(true);
  }

  private drawTile(square: Square, index: number): Piece[] {
    const { add } = this.painter;
    const { x, y } = tileCenter(index);
    const look = tileLook(square, index);
    const chip = add.image(x, y, look.chip).setRotation(tileAngle(index));
    if (look.dress === null) {
      const style = {
        ...TEXT_STYLE,
        fontSize: px(TYPE.caption),
        align: 'center',
        wordWrap: { width: LABEL_WRAP },
      };
      return [chip, add.text(x, y, square.label, style).setOrigin(0.5)];
    }
    const { badge, icon, iconTint } = look.dress;
    return [
      chip,
      add.image(x, y, badge),
      add.image(x, y, icon).setDisplaySize(ICON_SIZE, ICON_SIZE).setTint(iconTint),
    ];
  }
}

function drawRibbon(scene: Phaser.Scene): void {
  const ribbon = scene.add.graphics();
  ribbon.lineStyle(RIBBON_WIDTH, 0xffffff, RIBBON_ALPHA);
  ribbon.beginPath();
  const first = tileCenter(0);
  ribbon.moveTo(first.x, first.y);
  for (let index = 1; index < STAGE_LENGTH; index++) {
    const { x, y } = tileCenter(index);
    ribbon.lineTo(x, y);
  }
  ribbon.strokePath();
  ribbon.fillStyle(0xffffff, RIBBON_ALPHA);
  ribbon.fillCircle(first.x, first.y, RIBBON_WIDTH / 2);
  const last = tileCenter(STAGE_LENGTH - 1);
  ribbon.fillCircle(last.x, last.y, RIBBON_WIDTH / 2);
}

function drawGoalGlow(scene: Phaser.Scene): void {
  const goal = tileCenter(GOAL_INDEX);
  const glow = scene.add.circle(goal.x, goal.y, GOAL_GLOW_RADIUS, ACCENT, 0.1);
  scene.tweens.add({
    targets: glow,
    alpha: { from: 0.05, to: 0.16 },
    duration: 900,
    yoyo: true,
    repeat: -1,
    ease: 'Sine.easeInOut',
  });
}

function buildRing(scene: Phaser.Scene): Phaser.GameObjects.Image {
  const home = tileCenter(0);
  const ring = scene.add
    .image(home.x, home.y, YOU_RING_TEXTURES[0])
    .setDepth(RING_DEPTH)
    .setVisible(false);
  scene.tweens.add({
    targets: ring,
    alpha: YOU_RING_DIM,
    duration: YOU_RING_PULSE,
    yoyo: true,
    repeat: -1,
    ease: 'Sine.easeInOut',
  });
  return ring;
}

export type PhaserBoard = Board<
  Phaser.GameObjects.GameObject,
  Phaser.GameObjects.Image,
  Phaser.GameObjects.Image
>;

function buildTokens(scene: Phaser.Scene): Phaser.GameObjects.Image[] {
  const start = tokenCenter(0, 0);
  return Array.from({ length: SEAT_COUNT }, () =>
    scene.add
      .image(start.x, start.y, PAWN_TEXTURES[0])
      .setOrigin(PAWN_ORIGIN_X, PAWN_ORIGIN_Y)
      .setDepth(TOKEN_DEPTH)
      .setVisible(false),
  );
}

export function buildBoard(
  scene: Phaser.Scene,
  seatOf: (player: number) => number,
  reducedMotion: () => boolean,
): PhaserBoard {
  const backdrop = scene.add.container(0, 0);
  const ambience = new Ambience(ambientEmitter(scene), reducedMotion);
  drawRibbon(scene);
  drawGoalGlow(scene);
  const tiles = scene.add.container(0, 0);
  const parts = { backdrop, tiles, tokens: buildTokens(scene), ring: buildRing(scene), ambience };
  const painter = { add: scene.add, backdrop: (stage: number) => drawBackdrop(scene, stage) };
  return new Board<
    Phaser.GameObjects.GameObject,
    Phaser.GameObjects.Image,
    Phaser.GameObjects.Image
  >(parts, painter, seatOf);
}
