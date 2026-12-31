import { describe, expect, it } from 'vitest';
import { fitTrick, showTrick } from '../trickFit.ts';

function line(room: number, perChar: { full: number; small: number }) {
  const attributes = new Set<string>();
  return {
    textContent: '',
    clientWidth: room,
    get scrollWidth() {
      const size = attributes.has('data-small') ? perChar.small : perChar.full;
      return this.textContent.length * size;
    },
    toggleAttribute(name: string, force?: boolean) {
      if (force) attributes.add(name);
      else attributes.delete(name);
      return attributes.has(name);
    },
    small: () => attributes.has('data-small'),
  };
}

describe('showTrick', () => {
  it('keeps the full size when the name fits on one line', () => {
    const element = line(300, { full: 20, small: 16 });
    showTrick(element, 'インディ +377');
    expect(element.textContent).toBe('インディ +377');
    expect(element.small()).toBe(false);
  });

  it('steps down to the small size when the name would overflow the line', () => {
    const element = line(300, { full: 20, small: 16 });
    showTrick(element, 'ギリギリ スイッチ テールプレス 180 バター +199');
    expect(element.small()).toBe(true);
  });

  it('goes back to full size for the next short name', () => {
    const element = line(300, { full: 20, small: 16 });
    showTrick(element, 'ギリギリ スイッチ テールプレス 180 バター +199');
    showTrick(element, 'インディ');
    expect(element.small()).toBe(false);
  });

  it('leaves the line alone when the text has not changed', () => {
    const element = line(300, { full: 20, small: 16 });
    showTrick(element, 'インディ');
    element.toggleAttribute('data-small', true);
    showTrick(element, 'インディ');
    expect(element.small()).toBe(true);
  });

  it('refits the same name when the line gets narrower', () => {
    const element = line(600, { full: 20, small: 16 });
    showTrick(element, 'ギリギリ スイッチ テールプレス 180 バター +199');
    expect(element.small()).toBe(false);
    element.clientWidth = 300;
    fitTrick(element);
    expect(element.small()).toBe(true);
  });
});
