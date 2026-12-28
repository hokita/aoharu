import type Phaser from 'phaser';
import type { RoomSummary } from '../../core/lobbyView';
import { addRow } from '../sheet/controls';
import type { Sheet } from '../sheet/sheet';
import { SURFACES } from '../sheet/surface';
import { sheetText } from '../sheet/text';
import { TYPE } from '../typeScale';
import { LOBBY_LAYOUT, listWindow, lobbyLines, scrollAfterDrag, scrollWithin } from './lobbyLayout';
import { roomDetail } from './lobbyRows';

const { listTop, listBottom, rowHeight, hintY } = LOBBY_LAYOUT;
const LIST_STATUS_Y = listTop + 40;

export class LobbyList {
  private scroll = 0;
  private drag: { scroll: number; fromY: number } | null = null;
  private dragged = false;
  private rooms: readonly RoomSummary[] = [];
  private status = '';
  private readonly rows: Sheet;
  private readonly listText: Phaser.GameObjects.Text;
  private readonly footText: Phaser.GameObjects.Text;

  constructor(
    private readonly scene: Phaser.Scene,
    sheet: Sheet,
    private readonly open: (roomId: string) => void,
    private readonly painted: (texts: Phaser.GameObjects.Text[]) => void,
  ) {
    const { ink, mute } = SURFACES[sheet.surface];
    const middle = (sheet.frame.left + sheet.frame.right) / 2;
    this.rows = { ...sheet, container: scene.add.container(0, 0) };
    this.listText = sheetText(scene, middle, LIST_STATUS_Y, '', TYPE.body, ink).setOrigin(0.5);
    this.footText = sheetText(scene, middle, hintY, '', TYPE.caption, mute).setOrigin(0.5, 0);
    sheet.container.add([this.rows.container, this.listText, this.footText]);
    this.listen();
  }

  show(rooms: readonly RoomSummary[], status: string): void {
    this.rooms = rooms;
    this.status = status;
    this.scroll = scrollWithin(this.scroll, rooms.length);
    this.draw();
  }

  rewind(): void {
    this.scroll = 0;
  }

  private draw(): void {
    this.rows.container.removeAll(true);
    const window = listWindow(this.rooms.length, this.scroll);
    const texts = window.rows.flatMap(({ index, top }) => {
      const room = this.rooms[index];
      return addRow(this.scene, this.rows, {
        y: top,
        height: rowHeight,
        label: room.id,
        value: roomDetail(room),
        divider: index < this.rooms.length - 1 && top + rowHeight < listBottom,
        onTap: () => {
          if (!this.dragged) this.open(room.id);
        },
      });
    });
    const lines = lobbyLines(this.status, window);
    this.listText.setText(lines.list);
    this.footText.setText(lines.foot);
    this.painted([...texts, this.listText, this.footText]);
  }

  private scrollTo(scroll: number): void {
    const next = scrollWithin(scroll, this.rooms.length);
    if (next === this.scroll) return;
    this.scroll = next;
    this.draw();
  }

  private listen(): void {
    const input = this.scene.input;
    input.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      this.dragged = false;
      const inList = pointer.y >= listTop && pointer.y < listBottom;
      this.drag = inList ? { scroll: this.scroll, fromY: pointer.y } : null;
    });
    input.on('pointermove', (pointer: Phaser.Input.Pointer) => {
      if (this.drag === null || !pointer.isDown) return;
      const scroll = scrollAfterDrag(this.drag, pointer.y);
      if (scroll !== this.drag.scroll) this.dragged = true;
      this.scrollTo(scroll);
    });
    input.on('pointerup', () => {
      this.drag = null;
    });
    input.on('wheel', (_pointer: unknown, _over: unknown, _dx: number, dy: number) => {
      this.scrollTo(this.scroll + Math.sign(dy));
    });
  }
}
