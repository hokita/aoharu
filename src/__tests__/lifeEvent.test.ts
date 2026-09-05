import { describe, expect, it } from 'vitest';

import { boardButtons, eventPanel, RETRY_LABEL } from '../ui/lifeEvent';

describe('eventPanel', () => {
  it('shows the card alone first, offering to go on', () => {
    expect(eventPanel(0, true)).toEqual({
      showStats: false,
      button: { label: 'つぎへ', spinner: false },
    });
  });

  it('adds the stat changes on the second step, offering to close', () => {
    expect(eventPanel(1, true)).toEqual({
      showStats: true,
      button: { label: 'とじる', spinner: false },
    });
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

  // The popup cannot move until the room does, so the tap needs to show for
  // itself that it is working — otherwise a slow write looks exactly like a
  // swallowed one.
  it('turns the ring in the button while the write is in flight', () => {
    expect(eventPanel(0, true, 'waiting')).toEqual({
      showStats: false,
      button: { label: null, spinner: true },
    });
    // The stats stay where the step put them: waiting is about the button.
    expect(eventPanel(1, true, 'waiting')).toEqual({
      showStats: true,
      button: { label: null, spinner: true },
    });
  });

  // A tap that never reached the room leaves the popup exactly where it was,
  // so an unchanged label would read as the same dead button that swallowed
  // the first tap.
  it('asks for the tap again when the last one never landed', () => {
    expect(eventPanel(0, true, 'retry')).toEqual({
      showStats: false,
      button: { label: RETRY_LABEL, spinner: false },
    });
    expect(eventPanel(1, true, 'retry')).toEqual({
      showStats: true,
      button: { label: RETRY_LABEL, spinner: false },
    });
  });

  // Nothing about a write in flight, or one that failed, gives a spectator a
  // button — or reopens a popup the room has already closed.
  it('offers nothing where there was no button', () => {
    expect(eventPanel(0, false, 'retry').button).toBeNull();
    expect(eventPanel(0, false, 'waiting').button).toBeNull();
    expect(eventPanel(2, true, 'retry').button).toBeNull();
    expect(eventPanel(2, true, 'waiting').button).toBeNull();
  });
});

describe('boardButtons', () => {
  it('leaves both live on an open board', () => {
    expect(
      boardButtons({ event: false, result: false, status: false, job: false, exam: false }),
    ).toEqual({
      reset: true,
      status: true,
    });
  });

  // The event popup is the exception: only its thrower can close it, so
  // リセット has to stay reachable or a vanished thrower strands the table.
  it('keeps リセット live under the event popup', () => {
    expect(
      boardButtons({ event: true, result: false, status: false, job: false, exam: false }),
    ).toEqual({
      reset: true,
      status: false,
    });
  });

  it('disables both under the result panel', () => {
    expect(
      boardButtons({ event: false, result: true, status: false, job: false, exam: false }),
    ).toEqual({
      reset: false,
      status: false,
    });
  });

  it('disables both under the status panel', () => {
    expect(
      boardButtons({ event: false, result: false, status: true, job: false, exam: false }),
    ).toEqual({
      reset: false,
      status: false,
    });
  });

  // Same stranding argument as the event popup: only the choosing player can
  // act, and if they close the tab the other three need a way out.
  it('keeps リセット live under the job modal', () => {
    expect(
      boardButtons({ event: false, result: false, status: false, job: true, exam: false }),
    ).toEqual({
      reset: true,
      status: false,
    });
  });

  // Same stranding argument again: only the examinee can act, and if they
  // close the tab the other three need a way out. Distinct from the job
  // modal's own case only in which flag drives it — the rule is identical.
  it('keeps リセット live under the exam modal, and drops ステータス', () => {
    expect(
      boardButtons({ event: false, result: false, status: false, job: false, exam: true }),
    ).toEqual({
      reset: true,
      status: false,
    });
  });
});
