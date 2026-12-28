import type Phaser from 'phaser';
import type { FriendsView } from '../core/friendsView';
import { FRIENDS_LAYOUT } from './friendsLayout';
import { bindTap, setHitLive } from './sheet/hit';
import { listenListScroll } from './sheet/listScroll';
import { clampScroll, dragScroll, listLines, windowOf } from './sheet/listWindow';
import { drawDivider } from './sheet/shapes';
import type { Sheet } from './sheet/sheet';
import { SURFACES } from './sheet/surface';
import { sheetText } from './sheet/text';
import { TYPE } from './typeScale';

const { list, footY } = FRIENDS_LAYOUT;
const LIST_BOTTOM = list.top + list.rows * list.rowHeight;
const ACTION_GAP = 20;
const ACTION_PAD = 8;
const LIST_STATUS_Y = list.top + 40;

type Row = FriendsView['rows'][number];

export interface FriendAnswers {
  answer(from: string, accept: boolean): void;
}

export class FriendsList {
  private scroll = 0;
  private rows: readonly Row[] = [];
  private status = '';
  private readonly layer: Phaser.GameObjects.Container;
  private readonly listText: Phaser.GameObjects.Text;
  private readonly footText: Phaser.GameObjects.Text;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly sheet: Sheet,
    private readonly answers: FriendAnswers,
    private readonly painted: (texts: Phaser.GameObjects.Text[]) => void,
  ) {
    const { ink, mute } = SURFACES[sheet.surface];
    const middle = (sheet.frame.left + sheet.frame.right) / 2;
    this.layer = scene.add.container(0, 0);
    this.listText = sheetText(scene, middle, LIST_STATUS_Y, '', TYPE.body, ink).setOrigin(0.5);
    this.footText = sheetText(scene, middle, footY, '', TYPE.caption, mute).setOrigin(0.5, 0);
    sheet.container.add([this.layer, this.listText, this.footText]);
    listenListScroll(
      scene.input,
      { top: list.top, bottom: LIST_BOTTOM },
      { scroll: () => this.scroll, scrollTo: (scroll) => this.scrollTo(scroll) },
      (drag, y) => dragScroll(list, drag, y),
    );
  }

  show(rows: readonly Row[], status: string): void {
    this.rows = rows;
    this.status = status;
    this.scroll = clampScroll(list, this.scroll, rows.length);
    this.draw();
  }

  private scrollTo(scroll: number): void {
    const next = clampScroll(list, scroll, this.rows.length);
    if (next === this.scroll) return;
    this.scroll = next;
    this.draw();
  }

  private draw(): void {
    this.layer.removeAll(true);
    const window = windowOf(list, this.rows.length, this.scroll);
    const texts = window.rows.flatMap(({ index, top }) => {
      const last = index === this.rows.length - 1 || top + list.rowHeight >= LIST_BOTTOM;
      return this.drawRow(this.rows[index], top, !last);
    });
    const lines = listLines(this.status, window, 'にん');
    this.listText.setText(lines.list);
    this.footText.setText(lines.foot);
    this.painted([...texts, this.listText, this.footText]);
  }

  private drawRow(row: Row, top: number, divider: boolean): Phaser.GameObjects.Text[] {
    const { ink, mute } = SURFACES[this.sheet.surface];
    const { left, right } = this.sheet.frame;
    const middle = top + list.rowHeight / 2;
    const name = sheetText(this.scene, left, middle, row.name, TYPE.body, ink).setOrigin(0, 0.5);
    this.layer.add(name);
    if (divider) {
      const pen = this.scene.add.graphics();
      drawDivider(pen, { left, right, y: top + list.rowHeight }, this.sheet.surface);
      this.layer.add(pen);
    }
    if (row.kind === 'friend') return [name];
    const decline = this.action(right, middle, 'ことわる', mute, () =>
      this.answers.answer(row.uid, false),
    );
    const accept = this.action(
      decline.x - decline.width - ACTION_GAP,
      middle,
      'うけいれる',
      ink,
      () => this.answers.answer(row.uid, true),
    );
    return [name, accept, decline];
  }

  private action(
    right: number,
    middle: number,
    label: string,
    color: string,
    onTap: () => void,
  ): Phaser.GameObjects.Text {
    const text = sheetText(this.scene, right, middle, label, TYPE.body, color).setOrigin(1, 0.5);
    const hit = this.scene.add
      .rectangle(
        right + ACTION_PAD,
        middle,
        text.width + 2 * ACTION_PAD,
        list.rowHeight,
        0x000000,
        0,
      )
      .setOrigin(1, 0.5);
    bindTap(hit, onTap);
    setHitLive(hit, true);
    this.layer.add([text, hit]);
    return text;
  }
}
