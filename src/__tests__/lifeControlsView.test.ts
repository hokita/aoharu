import { describe, expect, it, vi } from 'vitest';

import { REST_STRESS_MIN } from '../core/life/board';
import { START_STATS } from '../core/life/stats';
import {
  cardsButtonView,
  restButtonView,
  spinState,
  type TableGate,
} from '../ui/life/controls/controlsView';
import { player } from './support/lifeBuilders';

const open: TableGate = { halted: false, animating: false, queued: 0, covered: false };
const spin = (gate: Partial<TableGate> = {}, turn: { myTurn?: boolean; tumbling?: boolean } = {}) =>
  spinState({ ...open, ...gate }, { myTurn: true, tumbling: false, ...turn });

describe('spinState', () => {
  it('arms ルーレット on your own turn with nothing in the way', () => {
    expect(spin()).toEqual({ mode: 'roll', dropTumble: false });
  });

  it('offers なげる！ while the die is tumbling on your turn', () => {
    expect(spin({}, { tumbling: true })).toEqual({ mode: 'throw', dropTumble: false });
  });

  it('disables it and takes the die down under any panel', () => {
    expect(spin({ covered: true }, { tumbling: true })).toEqual({
      mode: 'disabled',
      dropTumble: true,
    });
  });

  it('disables it and takes the die down on a room this device can no longer trust', () => {
    expect(spin({ halted: true })).toEqual({ mode: 'disabled', dropTumble: true });
  });

  it('disables it and takes the die down when the turn is not yours', () => {
    expect(spin({}, { myTurn: false, tumbling: true })).toEqual({
      mode: 'disabled',
      dropTumble: true,
    });
  });

  it('disables it and takes the die down while a replay is queued', () => {
    expect(spin({ queued: 1 })).toEqual({ mode: 'disabled', dropTumble: true });
  });

  it('disables it while a turn is animating, without touching the die', () => {
    expect(spin({ animating: true }, { tumbling: true })).toEqual({
      mode: 'disabled',
      dropTumble: false,
    });
  });
});

function stressed(stress: number) {
  return { ...player('ひろ'), stats: { ...START_STATS, stress } };
}

describe('restButtonView', () => {
  const rest = (
    gate: Partial<TableGate>,
    stress: number,
    more: { tumbling?: boolean; canRest?: boolean } = {},
  ) =>
    restButtonView(
      { ...open, ...gate },
      {
        player: stressed(stress),
        tumbling: more.tumbling ?? false,
        canRest: () => more.canRest ?? true,
      },
    );

  it('stays off screen while there is too little stress to be worth shedding', () => {
    expect(rest({}, REST_STRESS_MIN - 1)).toEqual({ visible: false, live: false });
  });

  it('offers the break once stress reaches the threshold', () => {
    expect(rest({}, REST_STRESS_MIN)).toEqual({ visible: true, live: true });
  });

  it('shows it dead when the rules forbid a rest now, under a panel, mid-turn or with a die in hand', () => {
    expect(rest({}, 90, { canRest: false })).toEqual({ visible: true, live: false });
    expect(rest({ covered: true }, 90).live).toBe(false);
    expect(rest({ animating: true }, 90).live).toBe(false);
    expect(rest({}, 90, { tumbling: true }).live).toBe(false);
    expect(rest({ halted: true }, 90).live).toBe(false);
    expect(rest({ queued: 1 }, 90).live).toBe(false);
  });

  it('never asks the rules while the table is held, which may hold a rejected state', () => {
    const canRest = vi.fn(() => true);

    restButtonView({ ...open, halted: true }, { player: stressed(90), tumbling: false, canRest });

    expect(canRest).not.toHaveBeenCalled();
  });

  it('keeps it off a spectator’s screen', () => {
    expect(restButtonView(open, { player: null, tumbling: false, canRest: () => true })).toEqual({
      visible: false,
      live: false,
    });
  });
});

describe('cardsButtonView', () => {
  const holding = { ...player('ひろ'), cards: ['boots', 'mischief'] };

  it('counts your hand and arms the button when cards can be used', () => {
    expect(cardsButtonView(open, { seated: true, player: holding, canUse: () => true })).toEqual({
      visible: true,
      count: '2まい',
      live: true,
    });
  });

  it('shows it dead when cards cannot be used, or anything holds the table', () => {
    expect(cardsButtonView(open, { seated: true, player: holding, canUse: () => false }).live).toBe(
      false,
    );
    expect(
      cardsButtonView(
        { ...open, covered: true },
        { seated: true, player: holding, canUse: () => true },
      ).live,
    ).toBe(false);
    expect(
      cardsButtonView({ ...open, queued: 2 }, { seated: true, player: holding, canUse: () => true })
        .live,
    ).toBe(false);
  });

  it('never asks the rules while the table is held', () => {
    const canUse = vi.fn(() => true);

    cardsButtonView({ ...open, halted: true }, { seated: true, player: holding, canUse });

    expect(canUse).not.toHaveBeenCalled();
  });

  it('keeps it off a spectator’s screen', () => {
    expect(cardsButtonView(open, { seated: false, player: null, canUse: () => true })).toEqual({
      visible: false,
      count: '',
      live: false,
    });
  });
});
