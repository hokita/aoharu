import { describe, expect, it } from 'vitest';

import { flow, initialFlow, type SnowFlow } from '../core/snow/flow';
import { SNOW_GLYPHS, screenFor } from '../core/snow/screens';

const loaded = (best: number | null): SnowFlow => flow(initialFlow(best), { type: 'loaded' });
const result = (score: number, best: number, newBest: boolean): SnowFlow => ({
  ...loaded(best),
  phase: 'result',
  score,
  newBest,
});

describe('screenFor', () => {
  it('carries the board on the result sheet only', () => {
    const riding = flow(loaded(null), { type: 'start', seed: 1 });
    const others = [
      initialFlow(null),
      loaded(null),
      flow(riding, { type: 'hidden' }),
      flow(initialFlow(null), { type: 'loadFailed' }),
      flow(initialFlow(null), { type: 'unsupported' }),
    ];
    expect(others.map((state) => screenFor(state)?.board)).toEqual([
      false,
      false,
      false,
      false,
      false,
    ]);
    expect(screenFor(result(1240, 1580, false))?.board).toBe(true);
  });

  it('shows the loading line with a way back', () => {
    expect(screenFor(initialFlow(null))).toEqual({
      heading: 'よみこみ中…',
      lines: [],
      back: true,
      board: false,
    });
  });

  it('shows the title with the best distance', () => {
    expect(screenFor(loaded(1580))).toEqual({
      heading: '白銀',
      lines: [
        '山をくだれ、どこまでも',
        '画面の左右をおして まがる',
        'ジャンプ中は おして スピン',
        'ベスト 1,580 m',
      ],
      primary: { label: 'すべる', action: 'start' },
      back: true,
      board: false,
    });
  });

  it('hides the best line before the first run', () => {
    expect(screenFor(loaded(null))?.lines).toEqual([
      '山をくだれ、どこまでも',
      '画面の左右をおして まがる',
      'ジャンプ中は おして スピン',
    ]);
  });

  it('shows nothing over the slope while riding', () => {
    expect(screenFor(flow(loaded(null), { type: 'start', seed: 1 }))).toBeNull();
  });

  it('shows the distance and best after a run', () => {
    expect(screenFor(result(1240, 1580, false))).toEqual({
      heading: '1,240 m すべった',
      lines: ['ベスト 1,580 m'],
      primary: { label: 'もう一度', action: 'start' },
      text: { label: 'メニューへ', action: 'menu' },
      back: false,
      board: true,
    });
  });

  it('breaks the score into distance and tricks when tricks paid', () => {
    const state = result(434, 1580, false);
    const withTricks = { ...state, ride: { ...state.ride, z: 414.9, bonus: 20 } };
    expect(screenFor(withTricks)?.lines).toEqual([
      'きょり 414 m ＋ トリック 20 m',
      'ベスト 1,580 m',
    ]);
    expect(screenFor(state)?.lines).toEqual(['ベスト 1,580 m']);
  });

  it('names a landing caught mid-spin as the cause, above the breakdown and best', () => {
    const state = result(434, 1580, false);
    const missed = { ...state, ride: { ...state.ride, z: 414.9, bonus: 20, missed: 1.75 } };
    expect(screenFor(missed)?.lines).toEqual([
      'スピンの とちゅうで ちゃくち',
      'きょり 414 m ＋ トリック 20 m',
      'ベスト 1,580 m',
    ]);
  });

  it('has every glyph the trick readout and breakdown use', () => {
    for (const glyph of '360 +20 m＋きょりトリック') expect(SNOW_GLYPHS).toContain(glyph);
  });

  it('celebrates a new best', () => {
    expect(screenFor(result(1600, 1600, true))?.lines).toEqual(['ベストこうしん！']);
  });

  it('offers a reload when the slope fails', () => {
    expect(screenFor(flow(initialFlow(null), { type: 'loadFailed' }))).toEqual({
      heading: 'よみこめませんでした',
      lines: [],
      primary: { label: 'ページをよみこみなおす', action: 'reload' },
      back: true,
      board: false,
    });
  });

  it('sends the player back when the device cannot play', () => {
    expect(screenFor(flow(initialFlow(null), { type: 'unsupported' }))).toEqual({
      heading: 'この端末では あそべません',
      lines: [],
      text: { label: 'メニューへ', action: 'menu' },
      back: false,
      board: false,
    });
  });

  it('waits for a tap to resume after a pause', () => {
    const paused = flow(flow(loaded(null), { type: 'start', seed: 1 }), { type: 'hidden' });
    expect(screenFor(paused)).toEqual({
      heading: 'ひと休み',
      lines: [],
      primary: { label: 'つづける', action: 'resume' },
      back: true,
      board: false,
    });
  });
});

describe('SNOW_GLYPHS', () => {
  it('covers every character the snow screens and HUD can show', () => {
    const states: SnowFlow[] = [
      initialFlow(null),
      loaded(1580),
      result(1240, 1580, false),
      result(1600, 1600, true),
      flow(initialFlow(null), { type: 'loadFailed' }),
      flow(initialFlow(null), { type: 'unsupported' }),
      flow(flow(loaded(null), { type: 'start', seed: 1 }), { type: 'hidden' }),
    ];
    const shown = states
      .map(screenFor)
      .flatMap((screen) =>
        screen === null
          ? []
          : [
              screen.heading,
              ...screen.lines,
              screen.primary?.label ?? '',
              screen.text?.label ?? '',
            ],
      )
      .join('');
    for (const glyph of new Set([...shown, ...'0123456789,メニュー'])) {
      expect(SNOW_GLYPHS).toContain(glyph);
    }
  });
});
