import type { Entry } from '@aoharu/life-core';
import { beforeEach, describe, expect, it, vi } from 'vitest';

interface ButtonOptions {
  label: string;
  kind: string;
  onTap: () => void;
}

interface RowOptions {
  label: string;
  value: string;
}

const fetchTop = vi.hoisted(() => vi.fn());
const loadLastPlayed = vi.hoisted(() => vi.fn());
const sceneStart = vi.hoisted(() => vi.fn());
const buttons = vi.hoisted((): ButtonOptions[] => []);
const rows = vi.hoisted((): RowOptions[] => []);

vi.mock('phaser', () => {
  const part: () => undefined = new Proxy(() => undefined, {
    get: (_target, key) => {
      if (key === 'then') return undefined;
      return key === Symbol.toPrimitive ? () => 0 : part;
    },
    apply: () => part,
  });
  class Scene {
    add = part;
    load = part;
    renderer = part;
    textures = part;
    tweens = part;
    scene = { start: sceneStart };
    sys = { isActive: () => true };
  }
  return { default: { Scene, WEBGL: 2 } };
});
vi.mock('../firebase', () => ({ fetchTop }));
vi.mock('../core/lastGame', () => ({ loadLastPlayed }));
vi.mock('../ui/sheet/controls', () => ({
  BUTTON_HEIGHT: 56,
  addBackLink: () => ({ label: {} }),
  addHeading: () => ({}),
  addButton: (_scene: unknown, _sheet: unknown, options: ButtonOptions) => {
    buttons.push(options);
    return { label: {} };
  },
  addRow: (_scene: unknown, _sheet: unknown, options: RowOptions) => {
    rows.push(options);
    return [];
  },
}));
vi.mock('../ui/sheet/text', () => ({ repaintWhenLoaded: vi.fn(), sheetText: vi.fn() }));
vi.mock('../ui/sheet/blur', () => ({ addBackdropBlur: () => [] }));
vi.mock('../ui/sheet/entrance', () => ({ fadeIn: vi.fn() }));
vi.mock('../ui/titleArt', () => ({
  drawTitleArt: vi.fn(),
  loadTitleArt: vi.fn(),
  TITLE_ART_KEY: 'title',
}));
vi.mock('../ui/reducedMotion', () => ({ reducedMotionReader: () => () => false }));

const { RankingScene } = await import('../scenes/RankingScene');

const BIRD: Entry[] = [{ uid: 'a', name: 'そら', score: 42, at: 0 }];

function answers() {
  const waiting: ((entries: Entry[]) => void)[] = [];
  fetchTop.mockImplementation(
    () =>
      new Promise<Entry[]>((resolve) => {
        waiting.push(resolve);
      }),
  );
  return async (entries: Entry[]) => {
    waiting.shift()?.(entries);
    await new Promise((resolve) => setTimeout(resolve, 0));
  };
}

function shownRows(): string[] {
  return rows.filter((row) => row.value !== '').map((row) => `${row.label} ${row.value}`);
}

beforeEach(() => {
  vi.clearAllMocks();
  buttons.length = 0;
  rows.length = 0;
  loadLastPlayed.mockReturnValue(null);
  vi.stubGlobal('window', { location: { search: '?debug=true' } });
});

describe('RankingScene', () => {
  it('opens on 青鳥 even in debug when storage still names 白銀 as played last', async () => {
    const answer = answers();
    loadLastPlayed.mockReturnValue('snow');

    new RankingScene().create();
    await answer(BIRD);

    expect(fetchTop.mock.calls).toEqual([['bird']]);
    expect(shownRows()).toEqual(['1  そら 42']);
  });

  it('shows the rows it already has on a second visit while it reads them again', async () => {
    const answer = answers();
    const scene = new RankingScene();
    scene.create();
    await answer(BIRD);
    rows.length = 0;

    scene.create();

    expect(shownRows()).toEqual(['1  そら 42']);
    expect(fetchTop.mock.calls).toEqual([['bird'], ['bird']]);
  });

  it('starts 青鳥 from the play button', () => {
    answers();
    new RankingScene().create();

    buttons.find((button) => button.kind === 'primary')?.onTap();

    expect(sceneStart.mock.calls).toEqual([['Bird']]);
  });
});
