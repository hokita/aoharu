import { LIFE_GLYPHS } from '@aoharu/life-core';
import { describe, expect, it } from 'vitest';
import { BADGE_GAP, BADGE_SIZE, BadgeStrip, countLabel, LABEL_GAP } from '../ui/life/badgeStrip';

const CHAR_WIDTH = 10;

function fakeIcon() {
  return {
    texture: '',
    x: 0,
    size: [0, 0],
    visible: false,
    setTexture(key: string) {
      this.texture = key;
      this.size = [0, 0];
      return this;
    },
    setDisplaySize(width: number, height: number) {
      this.size = [width, height];
      return this;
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

function fakeCount() {
  return {
    text: '',
    x: 0,
    visible: false,
    get width() {
      return this.text.length * CHAR_WIDTH;
    },
    setText(value: string) {
      this.text = value;
      return this;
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

function strip(slots = 4) {
  const icons = Array.from({ length: slots }, fakeIcon);
  const counts = Array.from({ length: slots }, fakeCount);
  const frame = { setX: () => frame, setVisible: () => frame };
  return { icons, counts, view: new BadgeStrip(icons, counts, frame) };
}

const one = (texture: string) => ({ texture, count: 1 });

describe('BadgeStrip', () => {
  it('lays the icons left to right and reports the width they take', () => {
    const { icons, view } = strip();

    const width = view.show([one('a'), one('b')]);

    expect(icons.map((icon) => [icon.texture, icon.x, icon.visible])).toEqual([
      ['a', 0, true],
      ['b', BADGE_SIZE + BADGE_GAP, true],
      ['', 0, false],
      ['', 0, false],
    ]);
    expect(width).toBe(2 * BADGE_SIZE + BADGE_GAP);
  });

  it('sizes each icon after its texture is set, whatever the source image size', () => {
    const { icons, view } = strip();

    view.show([one('a')]);

    expect(icons[0].size).toEqual([BADGE_SIZE, BADGE_SIZE]);
  });

  it('writes a count after a badge held more than once and moves the rest along', () => {
    const { icons, counts, view } = strip();

    const width = view.show([{ texture: 'baby', count: 3 }, one('ring')]);
    const countWidth = '×3'.length * CHAR_WIDTH;

    expect([counts[0].text, counts[0].x, counts[0].visible]).toEqual(['×3', BADGE_SIZE, true]);
    expect(counts[1].visible).toBe(false);
    expect(icons[1].x).toBe(BADGE_SIZE + countWidth + BADGE_GAP);
    expect(width).toBe(2 * BADGE_SIZE + countWidth + BADGE_GAP);
  });

  it('writes the partner name after its icon in place of a count', () => {
    const { icons, counts, view } = strip();

    const width = view.show([{ texture: 'heart', count: 1, label: 'みずき' }, one('award')]);
    const nameWidth = 'みずき'.length * CHAR_WIDTH;

    expect([counts[0].text, counts[0].x, counts[0].visible]).toEqual([
      'みずき',
      BADGE_SIZE + LABEL_GAP,
      true,
    ]);
    expect(icons[1].x).toBe(BADGE_SIZE + LABEL_GAP + nameWidth + BADGE_GAP);
    expect(width).toBe(2 * BADGE_SIZE + LABEL_GAP + nameWidth + BADGE_GAP);
  });

  it('hides everything and takes no width when there is nothing to show', () => {
    const { icons, counts, view } = strip();
    view.show([{ texture: 'baby', count: 2 }]);

    expect(view.show([])).toBe(0);
    expect([...icons, ...counts].some((part) => part.visible)).toBe(false);
  });

  it('draws only as many badges as it has slots', () => {
    const { icons, view } = strip(2);

    view.show([one('a'), one('b'), one('c')]);

    expect(icons.map((icon) => icon.texture)).toEqual(['a', 'b']);
  });
});

describe('countLabel', () => {
  it('is drawn only with glyphs the font preloads', () => {
    const missing = [...countLabel(1234567890)].filter((char) => !LIFE_GLYPHS.includes(char));

    expect(missing).toEqual([]);
  });
});
