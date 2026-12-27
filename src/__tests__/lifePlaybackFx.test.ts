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
    expect(kinds(plays[0].cues)).toEqual([
      'glow',
      'shake',
      'flip',
      'burst',
      'deltaChip',
      'deltaChip',
    ]);
  });

  it("sends no stat chips for another player's event", () => {
    const { host, plays } = fxHost({ mine: 1 });
    const log = landingOn('great');

    played(host).reveal(log, { ...twoPlayers(), last: log }, vi.fn());

    expect(kinds(plays[0].cues)).not.toContain('deltaChip');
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
