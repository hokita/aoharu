import { LIFE_GLYPHS } from '@aoharu/life-core';
import { describe, expect, it, vi } from 'vitest';
import type { Badge } from '../ui/life/badges';
import { OverlayPanel } from '../ui/life/overlay';
import { RESULT_COPY, RESULT_ROW_LEFT, ResultPanel } from '../ui/life/panels/result';
import { resultLines } from '../ui/life/panels/resultView';
import { createCelebration } from '../ui/life/particles';
import { TIER_GLOW } from '../ui/lifeTheme';
import { TYPE } from '../ui/typeScale';
import { fakeFxScene } from './support/fakeFxScene';
import {
  fakeButton,
  fakeMedal,
  fakeOverlayParts,
  fakeRowText,
  fakeSkipDim,
  fakeText,
  player,
  stateOf,
} from './support/lifeBuilders';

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

function setup(...names: string[]) {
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

function opened(...names: string[]) {
  const rig = setup(...names);
  return open(rig);
}

function open<R extends ReturnType<typeof setup>>(rig: R): R {
  rig.result.render(rig.lines(), 'ベスト 100');
  rig.result.setActive(true);
  rig.result.celebrate(rig.lines());
  return rig;
}

const runClock = (fx: ReturnType<typeof fakeFxScene>) => fx.advance(60_000);

describe('ResultPanel.render', () => {
  it('writes one row per player and hides the rest', () => {
    const { rows, medals, best, result, lines } = setup('ひろ', 'さくら');

    result.render(lines(), 'ベスト 100');

    expect(rows.map((row) => row.visible)).toEqual([true, true, false, false]);
    expect(rows[0].text).toMatch(/^1位/);
    expect([medals[0].visible, medals[3].visible]).toEqual([true, false]);
    expect(best.text).toBe('ベスト 100');
  });

  it('heads the sheet with the winner and their finish', () => {
    const { heading, caption, result, lines } = setup('ひろ', 'さくら');

    result.render(lines(), '');

    expect(heading.text).toBe('ひろ が 1位');
    expect(caption.text).toBe('ゴール');
  });

  it('shrinks a row that would overflow the panel', () => {
    const { rows, result, state, lines } = setup('ひろ');
    state.players[0].name = 'な'.repeat(30);

    result.render(lines(), '');

    expect(rows[0].fontSize).toBeLessThan(20);
  });

  it('gives every row the same size, so a long 1st-place line never sits smaller than the rest', () => {
    const { rows, result, state, lines } = setup('ひろ', 'さくら', 'かい');
    state.players[0].name = 'な'.repeat(30);

    result.render(lines(), '');

    const sizes = rows.slice(0, 3).map((row) => row.fontSize);
    expect(new Set(sizes).size).toBe(1);
    expect(sizes[0]).toBeLessThan(TYPE.label);
  });

  it('never shrinks a row below the caption size', () => {
    const { rows, result, state, lines } = setup('ひろ');
    state.players[0].name = 'な'.repeat(60);

    result.render(lines(), '');

    expect(rows[0].fontSize).toBe(TYPE.caption);
  });

  it('draws each row’s badges under it from its left edge, and none for an empty row', () => {
    const married = { ...player('さくら'), partner: 'married' as const, children: 2 };
    const rig = setup();
    const state = stateOf(married, player('ひろ'));
    const lines = resultLines(state, 0, (index) => index);

    rig.result.render(lines, '');

    expect(rig.badges[0]).toMatchObject({
      shown: lines[0].entry.badges,
      x: RESULT_ROW_LEFT,
      visible: true,
    });
    expect([rig.badges[2].visible, rig.badges[3].visible]).toEqual([false, false]);
  });

  it('shows the rows outright for a result merely rendered on arrival', () => {
    const { fx, rows, result, lines } = setup('ひろ', 'さくら');

    result.render(lines(), '');

    expect(fx.timers).toEqual([]);
    expect(rows.slice(0, 2).map((row) => row.alpha)).toEqual([1, 1]);
  });
});

describe('the result ceremony', () => {
  it('holds each row’s badges back until the row is revealed', () => {
    const { fx, badgeLayers } = opened('ひろ', 'さくら');
    expect(badgeLayers.slice(0, 2).map((layer) => layer.alpha)).toEqual([0, 0]);

    runClock(fx);

    expect(badgeLayers.slice(0, 2).map((layer) => layer.alpha)).toEqual([1, 1]);
  });

  it('keeps the heading that names the winner back until 1位 is revealed', () => {
    const { fx, heading, caption, rows } = opened('ひろ', 'さくら', 'かい');
    expect([heading.alpha, caption.alpha]).toEqual([0, 0]);

    while (rows[0].alpha === 0 && fx.timers.some((timer) => !timer.removed)) {
      expect(heading.alpha).toBe(0);
      const next = Math.min(...fx.timers.filter((timer) => !timer.removed).map((t) => t.at));
      fx.advance(next - fx.scene.time.now);
      fx.finishTweens();
    }
    expect(rows[1].alpha).toBe(1);

    runClock(fx);
    expect([heading.alpha, caption.alpha]).toEqual([1, 1]);
  });

  it('shows the heading at once when the ceremony is skipped', () => {
    const { dim, heading } = opened('ひろ', 'さくら');

    dim.handler?.();

    expect(heading.alpha).toBe(1);
  });

  it('reveals the ranking from last place up to first', () => {
    const { fx, rows } = opened('ひろ', 'さくら', 'かい');
    expect(rows.slice(0, 3).every((row) => row.alpha === 0)).toBe(true);
    const revealed: number[] = [];

    for (const timer of [...fx.timers].sort((a, b) => a.at - b.at)) {
      const before = rows.map((row) => row.text);
      fx.advance(timer.at - fx.scene.time.now);
      rows.forEach((row, index) => {
        if (row.text !== before[index] && !revealed.includes(index)) revealed.push(index);
      });
    }

    expect(revealed).toEqual([2, 1, 0]);
  });

  it('holds a drum roll before 1位, longer than the gap between the others', () => {
    const { fx } = opened('ひろ', 'さくら', 'かい');

    const at = fx.timers.map((timer) => timer.at).sort((a, b) => a - b);

    expect(at[2] - at[1]).toBeGreaterThan(at[1] - at[0]);
  });

  it('reserves the sustained confetti and the fanfare for 1位', () => {
    const { fx, confetti, cue } = opened('ひろ', 'さくら', 'かい');
    expect(confetti.start).not.toHaveBeenCalled();

    runClock(fx);

    expect(confetti.start).toHaveBeenCalledTimes(1);
    expect(confetti.explode).toHaveBeenCalledTimes(2);
    expect(cue.mock.calls).toEqual([[false], [false], [true]]);
  });

  it('counts a revealed total up from zero to the score it settles on', () => {
    const { fx, rows } = opened('ひろ', 'さくら');
    runClock(fx);
    const counter = fx.counters[0];
    const seen: string[] = [];

    for (const t of [0, 0.5, 1]) {
      counter.config.onUpdate({ getValue: () => t });
      seen.push(rows[1].text);
    }

    expect(seen[0]).toContain('  0');
    expect(seen[0]).not.toBe(seen[2]);
  });

  it('lands every row settled when the ceremony is skipped', () => {
    const { dim, rows, result, lines } = opened('ひろ', 'さくら', 'かい');
    const settled = lines().map((line) => line.entry);

    dim.handler?.();

    expect(rows.slice(0, 3).map((row) => [row.visible, row.alpha])).toEqual([
      [true, 1],
      [true, 1],
      [true, 1],
    ]);
    expect(rows[0].text).toContain(settled[0].name);
    expect(result).toBeDefined();
  });

  it('retires the pending beats and the skip’s hit area when it is skipped', () => {
    const { fx, dim } = opened('ひろ', 'さくら', 'かい');
    expect(dim.interactive).toBe(true);

    dim.handler?.();

    expect(fx.timers.every((timer) => timer.removed)).toBe(true);
    expect([dim.interactive, dim.handler]).toEqual([false, null]);
  });

  it('survives a repaint, keeping the beats it has left', () => {
    const { fx, rows, result, lines, confetti } = opened('ひろ', 'さくら', 'かい');

    result.render(lines(), '');

    expect(fx.timers.some((timer) => !timer.removed)).toBe(true);
    expect(rows.slice(0, 3).map((row) => row.alpha)).toEqual([0, 0, 0]);
    runClock(fx);
    expect(confetti.start).toHaveBeenCalledTimes(1);
  });

  it('reveals the repainted name when it lands mid-ceremony', () => {
    const { fx, rows, result, state, lines } = opened('ひろ', 'さくら');
    state.players[1].name = 'さくらこ';

    result.render(lines(), '');
    runClock(fx);

    expect(rows.some((row) => row.text.includes('さくらこ'))).toBe(true);
  });

  it('ends when the panel closes, stopping the confetti and releasing the skip', () => {
    const { dim, confetti, result } = opened('ひろ', 'さくら');

    result.setActive(false);

    expect([dim.interactive, dim.handler]).toEqual([false, null]);
    expect(confetti.stop).toHaveBeenCalled();
  });

  it('stops the winner’s confetti even though the ceremony ends first', () => {
    const { fx, confetti } = opened('ひろ', 'さくら');

    runClock(fx);

    expect(confetti.start).toHaveBeenCalledTimes(1);
    expect(confetti.stop).toHaveBeenCalled();
  });

  it('crowns the winner’s row with a gold glow when it is revealed', () => {
    const { fx, crowns, lines } = opened('ひろ', 'さくら', 'かい');
    const winnerRow = lines()[0].row;
    expect(crowns.map((crown) => crown.color)).toEqual([null, null, null, null]);

    runClock(fx);

    expect(crowns[winnerRow].color).toBe(TIER_GLOW.great);
    expect(crowns.filter((crown) => crown.color !== null)).toHaveLength(1);
  });

  it('keeps the crown but throws no confetti when reduced motion is preferred', () => {
    const rig = setup('ひろ', 'さくら', 'かい');
    rig.motion.reduced = true;
    const { fx, crowns, confetti, cue, lines } = open(rig);

    runClock(fx);

    expect(crowns[lines()[0].row].color).toBe(TIER_GLOW.great);
    expect(confetti.start).not.toHaveBeenCalled();
    expect(confetti.explode).not.toHaveBeenCalled();
    expect(cue.mock.calls).toEqual([[false], [false], [true]]);
  });

  it('still crowns the winner, without confetti, when the ceremony is skipped', () => {
    const { dim, crowns, confetti, lines } = opened('ひろ', 'さくら', 'かい');

    dim.handler?.();

    expect(crowns[lines()[0].row].color).toBe(TIER_GLOW.great);
    expect(confetti.start).not.toHaveBeenCalled();
  });

  it('takes the crown off when the panel closes', () => {
    const { fx, crowns, result } = opened('ひろ', 'さくら');
    runClock(fx);

    result.setActive(false);

    expect(crowns.every((crown) => crown.color === null)).toBe(true);
  });

  it('terminates on a solo table', () => {
    const { fx, rows, confetti } = opened('ひろ');

    runClock(fx);

    expect(rows[0].visible).toBe(true);
    expect(confetti.start).toHaveBeenCalledTimes(1);
  });
});

describe('the result sheet copy', () => {
  it('has every glyph preloaded', () => {
    const missing = [...RESULT_COPY.join('')].filter(
      (char) => char !== ' ' && !LIFE_GLYPHS.includes(char),
    );
    expect(missing).toEqual([]);
  });
});
