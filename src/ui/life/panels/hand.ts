import type Phaser from 'phaser';
import { WIDTH } from '../../../gameConfig';
import { repaintText } from '../../fontReady';
import { addPressEffect, DAY_INK, makeButton } from '../../lifeChrome';
import { STAT_ICONS } from '../../lifeTheme';
import { PLAYER_TEXT_CSS } from '../../playerColors';
import { px, TYPE } from '../../typeScale';
import { buildOverlay, type Hittable, OverlayPanel } from '../overlay';
import { TEXT_STYLE } from '../panelStyle';
import type { HandAction, HandButton, HandMode, HandView } from './handView';

const LIVE_ALPHA = 1;
const DEAD_BUTTON_ALPHA = 0.35;
const DEAD_LABEL_ALPHA = 0.5;

export interface CardMove {
  card: string;
  target?: number;
  face?: number;
}

export interface HandActions {
  play(move: CardMove): void;
  buy(): void;
  close(): void;
}

export interface HandPainter {
  paint(view: HandView, onPress: (action: HandAction) => void): Hittable[];
}

export class HandPanel {
  private mode: HandMode = 'hand';
  private pendingCard: string | null = null;
  private buttons: Hittable[] = [];

  constructor(
    readonly panel: OverlayPanel,
    private readonly painter: HandPainter,
    private readonly view: (mode: HandMode) => HandView,
    private readonly actions: HandActions,
  ) {}

  setActive(active: boolean): void {
    if (active) this.showHand();
    this.panel.setActive(active);
    if (active) return;
    for (const button of this.buttons) button.disableInteractive();
    this.forgetCard();
  }

  back(): void {
    if (this.mode === 'hand') {
      this.actions.close();
      return;
    }
    this.showHand();
  }

  private showHand(): void {
    this.forgetCard();
    this.render();
  }

  private forgetCard(): void {
    this.mode = 'hand';
    this.pendingCard = null;
  }

  private render(): void {
    this.buttons = this.painter.paint(this.view(this.mode), (action) => this.press(action));
  }

  private press(action: HandAction): void {
    if (action.type === 'buy') this.actions.buy();
    else if (action.type === 'card') this.pickCard(action.id, action.kind === 'attack');
    else if (action.type === 'target') this.playPending({ target: action.index });
    else this.playPending({ face: action.face });
  }

  private pickCard(id: string, attack: boolean): void {
    if (!attack && id !== 'aim') {
      this.actions.play({ card: id });
      return;
    }
    this.pendingCard = id;
    this.mode = attack ? 'target' : 'face';
    this.render();
  }

  private playPending(choice: { target?: number; face?: number }): void {
    const card = this.pendingCard;
    if (card === null) return;
    this.actions.play({ card, ...choice });
  }
}

class PhaserHandPainter implements HandPainter {
  constructor(
    private readonly scene: Phaser.Scene,
    private readonly title: Phaser.GameObjects.Text,
    private readonly backLabel: Phaser.GameObjects.Text,
    private readonly rows: Phaser.GameObjects.Container,
  ) {}

  paint(view: HandView, onPress: (action: HandAction) => void): Hittable[] {
    this.rows.removeAll(true);
    repaintText(this.title, view.title);
    repaintText(this.backLabel, view.back);
    const buttons: Hittable[] = [];
    for (const item of view.items) {
      if (item.type === 'button') buttons.push(this.button(item, onPress));
      else if (item.type === 'coin') this.coin(item.x, item.y);
      else this.text(item.x, item.y, item.text, item.alpha);
    }
    return buttons;
  }

  private text(x: number, y: number, text: string, alpha: number): void {
    this.rows.add(
      this.scene.add
        .text(x, y, text, { ...TEXT_STYLE, fontSize: px(TYPE.label) })
        .setOrigin(0, 0.5)
        .setAlpha(alpha),
    );
  }

  private coin(x: number, y: number): void {
    this.rows.add(
      this.scene.add
        .image(x, y, STAT_ICONS.money)
        .setOrigin(0, 0.5)
        .setDisplaySize(18, 18)
        .setTint(DAY_INK),
    );
  }

  private button(item: HandButton, onPress: (action: HandAction) => void): Hittable {
    const { x, y, width, height, text, fontSize, live } = item;
    const button = makeButton(this.scene, x, y, width, height, text, 'ghost', fontSize);
    button.image.setAlpha(live ? LIVE_ALPHA : DEAD_BUTTON_ALPHA);
    button.label.setAlpha(live ? LIVE_ALPHA : DEAD_LABEL_ALPHA);
    if (live) {
      button.image
        .setInteractive({ useHandCursor: true })
        .on('pointerdown', () => onPress(item.action));
      addPressEffect(this.scene, button);
    }
    if (item.seat !== undefined) button.label.setColor(PLAYER_TEXT_CSS[item.seat]);
    this.rows.add([button.image, button.label]);
    return button.image;
  }
}

export function buildHandPanel(
  scene: Phaser.Scene,
  view: (mode: HandMode) => HandView,
  actions: HandActions,
): HandPanel {
  const title = scene.add
    .text(0, -170, 'カード', { ...TEXT_STYLE, fontSize: px(TYPE.title) })
    .setOrigin(0.5);
  const rows = scene.add.container(0, 0);
  const close = makeButton(scene, 0, 165, 220, 52, 'とじる', 'primary', TYPE.label);
  const overlay = buildOverlay(scene, { key: 'life-panel-hand', width: WIDTH - 60, height: 420 }, [
    title,
    rows,
    close.image,
    close.label,
  ]);
  const painter = new PhaserHandPainter(scene, title, close.label, rows);
  const hand = new HandPanel(
    new OverlayPanel(scene, overlay, [close.image]),
    painter,
    view,
    actions,
  );
  close.image.on('pointerdown', () => hand.back());
  addPressEffect(scene, close);
  return hand;
}
