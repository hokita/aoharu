import { describe, expect, it } from 'vitest';
import { TIER_GLOW } from '../ui/lifeTheme';
import { open, opened, runClock, setup } from './support/resultRig';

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

  function openedTied() {
    const rig = setup('ひろ', 'さくら', 'かい');
    const [first, second, third] = rig.lines();
    const tied = [
      first,
      { ...second, entry: { ...second.entry, rank: 1, total: first.entry.total } },
      third,
    ];
    rig.result.render(tied, '');
    rig.result.setActive(true);
    rig.result.celebrate(tied);
    return { ...rig, tied };
  }

  it('crowns every row that shares 1位, with one drum roll and one confetti', () => {
    const { fx, crowns, confetti, cue, tied } = openedTied();

    runClock(fx);

    expect(crowns.map((crown) => crown.color)).toEqual([
      TIER_GLOW.great,
      TIER_GLOW.great,
      null,
      null,
    ]);
    expect(tied.map((line) => line.row)).toEqual([0, 1, 2]);
    expect(confetti.start).toHaveBeenCalledTimes(1);
    expect(cue.mock.calls.filter(([winner]) => winner)).toHaveLength(1);
  });

  it('crowns every row that shares 1位 when the ceremony is skipped', () => {
    const { dim, crowns } = openedTied();

    dim.handler?.();

    expect(crowns.slice(0, 3).map((crown) => crown.color)).toEqual([
      TIER_GLOW.great,
      TIER_GLOW.great,
      null,
    ]);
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
