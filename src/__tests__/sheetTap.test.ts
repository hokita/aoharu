import { describe, expect, it, vi } from 'vitest';
import { bindTap, TAP_SLOP } from '../ui/sheet/hit';

function fakeControl() {
  const handlers = new Map<string, ((pointer: { x: number; y: number }) => void)[]>();
  return {
    on(event: string, handler: (pointer: { x: number; y: number }) => void) {
      handlers.set(event, [...(handlers.get(event) ?? []), handler]);
      return this;
    },
    emit(event: string, x: number, y: number) {
      for (const handler of handlers.get(event) ?? []) handler({ x, y });
    },
  };
}

describe('bindTap', () => {
  it('fires when the press starts and ends on the control', () => {
    const control = fakeControl();
    const tapped = vi.fn();
    bindTap(control, tapped);

    control.emit('pointerdown', 100, 200);
    control.emit('pointerup', 102, 201);

    expect(tapped).toHaveBeenCalledOnce();
  });

  it('ignores a release that began somewhere else, like the end of a list drag', () => {
    const control = fakeControl();
    const tapped = vi.fn();
    bindTap(control, tapped);

    control.emit('pointerup', 100, 200);

    expect(tapped).not.toHaveBeenCalled();
  });

  it('ignores a press that moved past the slop before release', () => {
    const control = fakeControl();
    const tapped = vi.fn();
    bindTap(control, tapped);

    control.emit('pointerdown', 100, 200);
    control.emit('pointerup', 100, 200 - TAP_SLOP);

    expect(tapped).not.toHaveBeenCalled();
  });

  it('forgets a press once it is released, so a later stray release does nothing', () => {
    const control = fakeControl();
    const tapped = vi.fn();
    bindTap(control, tapped);

    control.emit('pointerdown', 100, 200);
    control.emit('pointerup', 100, 200);
    control.emit('pointerup', 100, 200);

    expect(tapped).toHaveBeenCalledOnce();
  });
});
