import type Phaser from 'phaser';

interface Scrollable {
  scroll(): number;
  scrollTo(scroll: number): void;
}

export function listenListScroll(
  input: Phaser.Input.InputPlugin,
  area: { top: number; bottom: number },
  list: Scrollable,
  dragged: (drag: { scroll: number; fromY: number }, y: number) => number,
): void {
  let drag: { scroll: number; fromY: number } | null = null;
  input.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
    const inList = pointer.y >= area.top && pointer.y < area.bottom;
    drag = inList ? { scroll: list.scroll(), fromY: pointer.y } : null;
  });
  input.on('pointermove', (pointer: Phaser.Input.Pointer) => {
    if (drag === null || !pointer.isDown) return;
    list.scrollTo(dragged(drag, pointer.y));
  });
  input.on('pointerup', () => {
    drag = null;
  });
  input.on('wheel', (_pointer: unknown, _over: unknown, _dx: number, dy: number) => {
    list.scrollTo(list.scroll() + Math.sign(dy));
  });
}
