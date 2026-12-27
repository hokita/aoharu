import type { Tier, TurnLog } from '@aoharu/life-core';
import { describe, expect, it } from 'vitest';
import {
  type FxCue,
  fxMoment,
  fxPlan,
  MAX_LIVE_PARTICLES,
  particleBudget,
} from '../ui/life/fxPlan';

const FALL = { label: '自転車で転ぶ', effects: { sport: -25, stress: 10 } };

function landing(event: TurnLog['event'] = FALL): TurnLog {
  return { player: 0, roll: 4, from: 2, to: 6, event, advancedFrom: null, step: 0 };
}

function plan(tier: Tier | null, overrides: { mine?: boolean; reducedMotion?: boolean } = {}) {
  return fxPlan(landing(), { tier, mine: true, reducedMotion: false, ...overrides });
}

const kinds = (cues: FxCue[]) => cues.map((cue) => cue.kind);

describe('fxPlan', () => {
  it('shakes the screen and glows red on a terrible landing', () => {
    const cues = plan('terrible');
    expect(kinds(cues)).toContain('shake');
    expect(cues).toContainEqual({ kind: 'glow', tier: 'terrible' });
  });

  it('bursts stars on a great landing without shaking', () => {
    const cues = plan('great');
    expect(cues).toContainEqual({ kind: 'burst', tier: 'great' });
    expect(kinds(cues)).not.toContain('shake');
  });

  it('bursts a puff on a terrible landing', () => {
    expect(plan('terrible')).toContainEqual({ kind: 'burst', tier: 'terrible' });
  });

  it.each(['good', 'bad'] as const)('neither shakes nor bursts on a %s landing', (tier) => {
    expect(kinds(plan(tier))).not.toContain('shake');
    expect(kinds(plan(tier))).not.toContain('burst');
  });

  it('flips the event card in with the dealt tier', () => {
    expect(plan('bad')).toContainEqual({ kind: 'flip', tier: 'bad' });
  });

  it('raises dust where the die lands', () => {
    expect(kinds(plan('good'))).toContain('dust');
  });

  it('sends one chip per stat the event changed', () => {
    const chips = plan('terrible').filter((cue) => cue.kind === 'deltaChip');
    expect(chips).toEqual([
      { kind: 'deltaChip', stat: 'sport', amount: -25 },
      { kind: 'deltaChip', stat: 'stress', amount: 10 },
    ]);
  });

  it('skips a chip for a stat the event left unchanged', () => {
    const cues = fxPlan(landing({ label: 'ふつうの日', effects: { money: 0, art: 5 } }), {
      tier: 'good',
      mine: true,
      reducedMotion: false,
    });
    expect(cues.filter((cue) => cue.kind === 'deltaChip')).toEqual([
      { kind: 'deltaChip', stat: 'art', amount: 5 },
    ]);
  });

  it("sends no chips for another player's event, since the stat card shows yours", () => {
    expect(kinds(plan('terrible', { mine: false }))).not.toContain('deltaChip');
  });

  it('only raises dust when the square has no event', () => {
    const cues = fxPlan(landing(null), { tier: null, mine: true, reducedMotion: false });
    expect(cues).toEqual([{ kind: 'dust' }]);
  });

  it('keeps only the glow when reduced motion is preferred', () => {
    const cues = plan('terrible', { reducedMotion: true });
    expect(cues).toEqual([{ kind: 'glow', tier: 'terrible' }]);
  });

  it.each(['great', 'terrible'] as const)(
    'never shakes or bursts with reduced motion (%s)',
    (tier) => {
      const reduced = kinds(plan(tier, { reducedMotion: true }));
      expect(reduced).not.toContain('shake');
      expect(reduced).not.toContain('burst');
    },
  );
});

describe('particleBudget', () => {
  it('grants what is left under the cap', () => {
    expect(particleBudget(100, 50)).toBe(20);
  });

  it('grants the whole request when there is room', () => {
    expect(particleBudget(0, 50)).toBe(50);
  });

  it('grants nothing once the cap is reached or passed', () => {
    expect(particleBudget(MAX_LIVE_PARTICLES, 10)).toBe(0);
    expect(particleBudget(MAX_LIVE_PARTICLES + 30, 10)).toBe(0);
  });

  it('caps at 120 live particles', () => {
    expect(MAX_LIVE_PARTICLES).toBe(120);
  });
});

describe('fxMoment', () => {
  it('plays dust at the impact, chips at the reveal, and the rest at the landing', () => {
    const cues = plan('terrible');
    expect(cues.map((cue) => [cue.kind, fxMoment(cue)])).toEqual([
      ['dust', 'impact'],
      ['glow', 'landing'],
      ['shake', 'landing'],
      ['flip', 'landing'],
      ['burst', 'landing'],
      ['deltaChip', 'reveal'],
      ['deltaChip', 'reveal'],
    ]);
  });
});
