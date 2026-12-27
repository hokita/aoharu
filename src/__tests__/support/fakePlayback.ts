import { vi } from 'vitest';

import type { FxTweens } from '../../ui/life/fxScene';
import type { PlaybackHost } from '../../ui/life/playback/host';
import { TurnPlayback } from '../../ui/life/playback/turnPlayback';
import { TurnResults } from '../../ui/life/playback/turnResults';
import type { TurnSplashes } from '../../ui/life/playback/turnSplash';
import { fakeBoard } from './fakeBoard';
import { fakeFxScene } from './fakeFxScene';

function idleHost(): PlaybackHost {
  const closed = { panel: { visible: false } };
  return {
    halted: false,
    state: null,
    board: fakeBoard((player) => player),
    header: { showStage: () => {} },
    event: { showStats: () => {} },
    fx: { play: () => {}, cover: () => ({ lift: () => {} }) },
    reducedMotion: () => false,
    hand: closed,
    status: closed,
    myPlayerIndex: () => null,
    cue: () => {},
    finishTurn: () => {},
    renderAll: () => {},
    renderStage: () => {},
    syncTokens: () => {},
    showYouRing: () => {},
    setSpinMode: () => {},
    throwDie: () => {},
    setEventActive: () => {},
    setHandActive: () => {},
    setStatusActive: () => {},
    setJobActive: () => {},
    setExamActive: () => {},
    renderEventContent: () => {},
    renderEventPanel: () => {},
  };
}

export function asHost<T extends object>(fake: T): T & PlaybackHost {
  return Object.assign(fake, { ...idleHost(), ...fake });
}

export function splashSpy(overrides: Partial<TurnSplashes> = {}) {
  return {
    hold: vi.fn<TurnSplashes['hold']>(),
    play: vi.fn<TurnSplashes['play']>(),
    announce: vi.fn<TurnSplashes['announce']>(),
    verdict: vi.fn<TurnSplashes['verdict']>(),
    stage: vi.fn<TurnSplashes['stage']>(),
    ...overrides,
  };
}

export function played<T extends object>(
  fake: T,
  options: { splash?: TurnSplashes; tweens?: FxTweens } = {},
): TurnPlayback {
  const tweens = options.tweens ?? fakeFxScene().scene.tweens;
  return new TurnPlayback({ tweens }, asHost(fake), options.splash ?? splashSpy());
}

export function resulted<T extends object>(
  fake: T,
  splash: TurnSplashes = splashSpy(),
): TurnResults {
  return new TurnResults(asHost(fake), splash);
}
