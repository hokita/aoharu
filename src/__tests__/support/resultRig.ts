import { vi } from 'vitest';
import type { Badge } from '../../ui/life/badges';
import { OverlayPanel } from '../../ui/life/overlay';
import { ResultPanel } from '../../ui/life/panels/result';
import { resultLines } from '../../ui/life/panels/resultView';
import { createCelebration } from '../../ui/life/particles';
import { fakeFxScene } from './fakeFxScene';
import {
  fakeButton,
  fakeMedal,
  fakeOverlayParts,
  fakeRowText,
  fakeSkipDim,
  fakeText,
  player,
  stateOf,
} from './lifeBuilders';

function fakeCrown() {
  return {
    color: null as number | null,
    show(color: number) {
      this.color = color;
    },
    hide() {
      this.color = null;
    },
  };
}

const STRIP_WIDTH = 40;

function fakeStrip() {
  return {
    shown: [] as Badge[],
    x: 0,
    visible: false,
    show(badges: Badge[]) {
      this.shown = badges;
      return badges.length === 0 ? 0 : STRIP_WIDTH;
    },
    setX(x: number) {
      this.x = x;
      return this;
    },
    setVisible(visible: boolean) {
      this.visible = visible;
      return this;
    },
  };
}

export function setup(...names: string[]) {
  const fx = fakeFxScene();
  const crowns = Array.from({ length: 4 }, fakeCrown);
  const motion = { reduced: false };
  const dim = fakeSkipDim();
  const overlay = { ...fakeOverlayParts(), dim };
  const rows = Array.from({ length: 4 }, fakeRowText);
  const medals = Array.from({ length: 4 }, fakeMedal);
  const badges = Array.from({ length: 4 }, fakeStrip);
  const badgeLayers = Array.from({ length: 4 }, fakeMedal);
  const best = fakeText();
  const heading = fakeRowText();
  const caption = fakeRowText();
  const confetti = { start: vi.fn(), stop: vi.fn(), explode: vi.fn() };
  const celebration = createCelebration(fx.scene.time, confetti);
  const cue = vi.fn();
  const result = new ResultPanel(
    new OverlayPanel(fx.scene, overlay, [fakeButton(), fakeButton()]),
    { rows, medals, badges, badgeLayers, best, heading, caption, skip: dim, crowns },
    fx.scene,
    celebration,
    { cue, reducedMotion: () => motion.reduced },
  );
  const state = stateOf(...names.map((name) => player(name)));
  const lines = () => resultLines(state, 0, (index) => index);
  return {
    fx,
    dim,
    overlay,
    rows,
    medals,
    badges,
    badgeLayers,
    best,
    heading,
    caption,
    confetti,
    cue,
    result,
    state,
    lines,
    crowns,
    motion,
  };
}

export function opened(...names: string[]) {
  const rig = setup(...names);
  return open(rig);
}

export function open<R extends ReturnType<typeof setup>>(rig: R): R {
  rig.result.render(rig.lines(), 'ベスト 100');
  rig.result.setActive(true);
  rig.result.celebrate(rig.lines());
  return rig;
}

export const runClock = (fx: ReturnType<typeof fakeFxScene>) => fx.advance(60_000);
