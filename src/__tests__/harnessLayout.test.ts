import { describe, expect, it } from 'vitest';
import { type Box, inset, layoutProblems } from '../../tools/harness/layoutProblems';

const PANEL: Box = { left: 0, top: 0, right: 300, bottom: 300 };

const at = (top: number, bottom: number, left = 50, right = 250): Box => ({
  left,
  top,
  right,
  bottom,
});

describe('layoutProblems', () => {
  it('passes texts that stack without touching', () => {
    expect(
      layoutProblems(PANEL, [
        { name: '初めての恋人', box: at(20, 50) },
        { name: 'みずき と つきあうことに', box: at(52, 74) },
      ]),
    ).toEqual([]);
  });

  it('names two texts whose boxes overlap', () => {
    expect(
      layoutProblems(PANEL, [
        { name: '初めての恋人', box: at(20, 50) },
        { name: 'みずき と つきあうことに', box: at(45, 70) },
      ]),
    ).toEqual(['"初めての恋人" overlaps "みずき と つきあうことに"']);
  });

  it('allows texts side by side on one row', () => {
    expect(
      layoutProblems(PANEL, [
        { name: '美容 40', box: at(100, 120, 20, 140) },
        { name: '+40', box: at(100, 120, 150, 180) },
      ]),
    ).toEqual([]);
  });

  it('measures a padded texture by what it draws inside the padding', () => {
    expect(inset(at(80, 160, 40, 260), 8)).toEqual(at(88, 152, 48, 252));
  });

  it('names a text that leaves the panel', () => {
    expect(layoutProblems(PANEL, [{ name: 'とじる', box: at(280, 310) }])).toEqual([
      '"とじる" leaves the panel',
    ]);
  });
});
