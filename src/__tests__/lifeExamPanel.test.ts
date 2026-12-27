import { describe, expect, it } from 'vitest';

import { OverlayPanel } from '../ui/life/overlay';
import { ExamPanel } from '../ui/life/panels/exam';
import { fakeFxScene } from './support/fakeFxScene';
import { fakeButton, fakeOverlayParts, fakeText } from './support/lifeBuilders';

function setup() {
  const parts = fakeOverlayParts();
  const bar = fakeText();
  const button = fakeButton();
  const exam = new ExamPanel(new OverlayPanel(fakeFxScene().scene, parts, [button]), bar, button);
  return { parts, bar, button, exam };
}

describe('ExamPanel', () => {
  it('writes the pass bar and arms the throw', () => {
    const { bar, button, exam } = setup();

    exam.render('3いじょうで合格');

    expect(bar.text).toBe('3いじょうで合格');
    expect([button.interactive, button.cursor]).toEqual([true, true]);
  });

  it('re-arms the throw on a repaint of the same bar', () => {
    const { button, exam } = setup();
    exam.render('3いじょうで合格');
    exam.disarm();

    exam.render('3いじょうで合格');

    expect(button.interactive).toBe(true);
  });

  it('arms the throw with the panel and disarms it on close', () => {
    const { parts, button, exam } = setup();

    exam.setActive(true);
    expect([parts.ui.visible, button.interactive]).toEqual([true, true]);

    exam.setActive(false);
    expect([parts.ui.visible, button.interactive]).toEqual([false, false]);
  });

  it('disarms the throw once thrown, leaving the panel up', () => {
    const { parts, button, exam } = setup();
    exam.setActive(true);

    exam.disarm();

    expect([parts.ui.visible, button.interactive]).toEqual([true, false]);
  });
});
