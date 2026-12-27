import { type LifeState, STAGES, type Tier, type TurnLog } from '@aoharu/life-core';
import { describe, expect, it, vi } from 'vitest';
import type { ThrowHooks } from '../ui/life/die';
import type { FxCue } from '../ui/life/fxPlan';
import { fakeBoard } from './support/fakeBoard';
import { played, resulted } from './support/fakePlayback';
import { player, stateOf } from './support/lifeBuilders';

const FALL = { label: '自転車で転ぶ', effects: { sport: -25, stress: 10 } };

function squareOf(tier: Tier): number {
  return STAGES[0].board.findIndex((square) => square.tier === tier);
}

function landingOn(tier: Tier): TurnLog {
  const to = squareOf(tier);
  return { player: 0, roll: 2, from: to - 2, to, event: FALL, advancedFrom: null, step: 0 };
}

function fxHost(options: { mine?: number | null; reduced?: boolean } = {}) {
  const plays: { cues: FxCue[]; square: number }[] = [];
  let hooks: ThrowHooks | null = null;
  const board = fakeBoard((index) => index);
  board.paint(0);
  const host = {
    board,
    fx: {
      play(cues: FxCue[], square: number) {
        plays.push({ cues, square });
      },
    },
    reducedMotion: () => options.reduced ?? false,
    myPlayerIndex: () => (options.mine === undefined ? 0 : options.mine),
    throwDie: (_roll: number, given: ThrowHooks) => {
      hooks = given;
    },
  };
  const land = () => {
    if (hooks === null) throw new Error('the die was never thrown');
    hooks.landed();
  };
  return { host, plays, land };
}

const twoPlayers = (): LifeState => stateOf(player('ひろ'), player('さくら'));
const kinds = (cues: FxCue[]) => cues.map((cue) => cue.kind);

describe('effects during a walk', () => {
  it('raises dust at the moment the die lands, not before', () => {
    const { host, plays, land } = fxHost();
    const log = landingOn('good');

    played(host).playWalk(log, twoPlayers(), vi.fn());
    expect(plays).toEqual([]);

    land();
    expect(plays).toEqual([{ cues: [{ kind: 'dust' }], square: log.to }]);
  });

  it('plays the landing effects on the square when a terrible event is revealed', () => {
    const { host, plays } = fxHost();
    const log = landingOn('terrible');

    played(host).reveal(log, { ...twoPlayers(), last: log }, vi.fn());

    expect(plays).toHaveLength(1);
    expect(plays[0].square).toBe(log.to);
    expect(kinds(plays[0].cues)).toEqual(['glow', 'shake', 'flip', 'burst']);
  });

  it('sends the stat chips when 「つぎへ」 reveals the stats, after their cells are shown', () => {
    const { host, plays } = fxHost();
    const order: string[] = [];
    const landed = landingOn('terrible');
    const revealed: TurnLog = { ...landed, step: 1 };
    const shown = { ...twoPlayers(), last: landed };
    const reveal = Object.assign(host, {
      state: shown,
      renderEventPanel: () => order.push('cells shown'),
    });
    const play = host.fx.play;
    host.fx.play = (cues, square) => {
      order.push('fx');
      play(cues, square);
    };

    played(reveal).playTurn({ ...twoPlayers(), last: revealed }, vi.fn());

    expect(plays).toEqual([
      {
        cues: [
          { kind: 'deltaChip', stat: 'sport', amount: -25 },
          { kind: 'deltaChip', stat: 'stress', amount: 10 },
        ],
        square: landed.to,
      },
    ]);
    expect(order).toEqual(['cells shown', 'fx']);
  });

  it("sends no chips when another player's stats are revealed", () => {
    const { host, plays } = fxHost({ mine: 1 });
    const landed = landingOn('great');
    const reveal = Object.assign(host, { state: { ...twoPlayers(), last: landed } });

    played(reveal).playTurn({ ...twoPlayers(), last: { ...landed, step: 1 } }, vi.fn());

    expect(plays.flatMap(({ cues }) => cues)).toEqual([]);
  });

  it('keeps only the landing glow, and no dust, when reduced motion is preferred', () => {
    const { host, plays, land } = fxHost({ reduced: true });
    const log = landingOn('terrible');

    played(host).playWalk(log, twoPlayers(), vi.fn());
    land();
    played(host).reveal(log, { ...twoPlayers(), last: log }, vi.fn());

    expect(plays.flatMap(({ cues }) => cues)).toEqual([{ kind: 'glow', tier: 'terrible' }]);
  });
});

describe('effects during an exam', () => {
  it('raises dust when the exam die lands', () => {
    const { host, plays, land } = fxHost();
    const log: TurnLog = {
      player: 0,
      roll: 0,
      from: 4,
      to: 4,
      event: null,
      exam: { roll: 5, required: 4, passed: true },
      advancedFrom: null,
      step: 0,
    };

    resulted(host).playExamResult(log, twoPlayers(), vi.fn());
    land();

    expect(plays).toEqual([{ cues: [{ kind: 'dust' }], square: 4 }]);
  });
});
