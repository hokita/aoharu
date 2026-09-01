import { describe, expect, it } from 'vitest';

import { boardButtons, eventPanel, RETRY_LABEL } from '../ui/lifeEvent';

describe('eventPanel', () => {
  it('shows the card alone first, offering to go on', () => {
    expect(eventPanel(0, true)).toEqual({ showStats: false, button: { label: 'つぎへ' } });
  });

  it('adds the stat changes on the second step, offering to close', () => {
    expect(eventPanel(1, true)).toEqual({ showStats: true, button: { label: 'とじる' } });
  });

  // Everyone else is a spectator of this popup: no button, and nothing in
  // its place — the header already names whose event it is.
  it('gives a player who did not throw no button at all', () => {
    expect(eventPanel(0, false)).toEqual({ showStats: false, button: null });
    expect(eventPanel(1, false)).toEqual({ showStats: true, button: null });
  });

  // Step 2 is the closed state; the scene hides the panel rather than
  // drawing it, but the shape stays total.
  it('offers nothing once the popup is closed', () => {
    expect(eventPanel(2, true).button).toBeNull();
    expect(eventPanel(2, false).button).toBeNull();
  });

  // A tap that never reached the room leaves the popup exactly where it was,
  // so an unchanged label would read as the same dead button that swallowed
  // the first tap.
  it('asks for the tap again when the last one never landed', () => {
    expect(eventPanel(0, true, true)).toEqual({ showStats: false, button: { label: RETRY_LABEL } });
    expect(eventPanel(1, true, true)).toEqual({ showStats: true, button: { label: RETRY_LABEL } });
  });

  // Nothing about a failed write gives a spectator a button, or reopens a
  // popup the room has already closed.
  it('offers no retry where there was no button', () => {
    expect(eventPanel(0, false, true).button).toBeNull();
    expect(eventPanel(2, true, true).button).toBeNull();
  });
});

describe('boardButtons', () => {
  it('leaves both live on an open board', () => {
    expect(boardButtons({ event: false, result: false, status: false })).toEqual({
      reset: true,
      status: true,
    });
  });

  // The event popup is the exception: only its thrower can close it, so
  // リセット has to stay reachable or a vanished thrower strands the table.
  it('keeps リセット live under the event popup', () => {
    expect(boardButtons({ event: true, result: false, status: false })).toEqual({
      reset: true,
      status: false,
    });
  });

  it('disables both under the result panel', () => {
    expect(boardButtons({ event: false, result: true, status: false })).toEqual({
      reset: false,
      status: false,
    });
  });

  it('disables both under the status panel', () => {
    expect(boardButtons({ event: false, result: false, status: true })).toEqual({
      reset: false,
      status: false,
    });
  });
});
