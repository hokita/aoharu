import type Phaser from 'phaser';
import { WIDTH } from '../../gameConfig';
import { addPressEffect, type Button, makeButton, setButtonLive } from '../lifeChrome';
import { TYPE } from '../typeScale';
import { LOBBY_LAYOUT, PAGER_Y } from './lobbyLayout';

const BUTTON_WIDTH = 112;
const BUTTON_OFFSET = 104;
const PAGER_BUTTON = {
  variant: 'ghost',
  width: BUTTON_WIDTH,
  height: LOBBY_LAYOUT.pagerHeight,
} as const;

export class LobbyPager {
  private readonly back: Button;
  private readonly next: Button;
  private readonly label: Phaser.GameObjects.Text;

  constructor(
    private readonly scene: Phaser.Scene,
    style: Phaser.Types.GameObjects.Text.TextStyle,
    onTurn: (delta: number) => void,
  ) {
    this.back = this.button(WIDTH / 2 - BUTTON_OFFSET, 'まえ', () => onTurn(-1));
    this.next = this.button(WIDTH / 2 + BUTTON_OFFSET, 'つぎ', () => onTurn(1));
    this.label = scene.add.text(WIDTH / 2, PAGER_Y, '', style).setOrigin(0.5);
  }

  show(page: number, count: number): void {
    const paged = count > 1;
    this.label.setVisible(paged).setText(`${page + 1} / ${count}`);
    this.toggle(this.back, paged, page > 0);
    this.toggle(this.next, paged, page < count - 1);
  }

  private button(x: number, text: string, onPress: () => void): Button {
    const button = makeButton(
      this.scene,
      x,
      PAGER_Y,
      BUTTON_WIDTH,
      LOBBY_LAYOUT.pagerHeight,
      text,
      'ghost',
      TYPE.label,
    );
    button.image.on('pointerdown', onPress);
    addPressEffect(this.scene, button);
    return button;
  }

  private toggle(button: Button, visible: boolean, live: boolean): void {
    button.image.setVisible(visible);
    button.label.setVisible(visible);
    setButtonLive(this.scene, button, PAGER_BUTTON, visible && live);
  }
}
