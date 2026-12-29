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
const selectTab = vi.hoisted((): ((gameKey: string) => void)[] => []);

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
vi.mock('../ui/rankingTabsRow', () => ({
  addRankingTabs: (
    _scene: unknown,
    _sheet: unknown,
    _y: number,
    _header: unknown,
    onSelect: (gameKey: string) => void,
  ) => {
    selectTab.push(onSelect);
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
const SNOW: Entry[] = [{ uid: 'b', name: 'ゆき', score: 2140, at: 0 }];

function answers() {
  const waiting = new Map<string, (entries: Entry[]) => void>();
  fetchTop.mockImplementation(
    (gameKey: string) =>
      new Promise<Entry[]>((resolve) => {
        waiting.set(gameKey, resolve);
      }),
  );
  return async (gameKey: string, entries: Entry[]) => {
    waiting.get(gameKey)?.(entries);
    await new Promise((resolve) => setTimeout(resolve, 0));
  };
}

function opened(lastPlayed?: string) {
  const scene = new RankingScene();
  scene.init({ debug: true, lastPlayed });
  scene.create();
  return scene;
}

function shownRows(): string[] {
  return rows.filter((row) => row.value !== '').map((row) => `${row.label} ${row.value}`);
}

beforeEach(() => {
  vi.clearAllMocks();
  buttons.length = 0;
  rows.length = 0;
  selectTab.length = 0;
  loadLastPlayed.mockReturnValue(null);
  vi.stubGlobal('window', { location: { search: '' } });
});

describe('RankingScene tabs', () => {
  it('ignores an answer for the tab the player has left', async () => {
    const answer = answers();
    opened();

    selectTab[0]('snow');
    await answer('snow', SNOW);
    rows.length = 0;
    await answer('bird', BIRD);

    expect(shownRows()).toEqual([]);
  });

  it('shows the answer for the tab the player is on, in that game’s units', async () => {
    const answer = answers();
    opened();

    selectTab[0]('snow');
    await answer('snow', SNOW);

    expect(shownRows()).toEqual(['1  ゆき 2,140 m']);
  });

  it('shows the rows it already has for a tab while it reads them again', async () => {
    const answer = answers();
    opened();
    await answer('bird', BIRD);
    selectTab[0]('snow');
    await answer('snow', SNOW);
    rows.length = 0;

    selectTab[selectTab.length - 1]('bird');

    expect(shownRows()).toEqual(['1  そら 42']);
    expect(fetchTop.mock.calls).toEqual([['bird'], ['snow'], ['bird']]);
  });

  it('replaces the rows it had with the new answer', async () => {
    const answer = answers();
    opened();
    await answer('bird', BIRD);
    selectTab[0]('snow');
    selectTab[selectTab.length - 1]('bird');
    rows.length = 0;

    await answer('bird', [{ uid: 'c', name: 'りん', score: 77, at: 0 }]);

    expect(shownRows()).toEqual(['1  りん 77']);
  });

  it('opens on the game played last, read from storage', () => {
    answers();
    loadLastPlayed.mockReturnValue('snow');

    opened();

    expect(fetchTop.mock.calls).toEqual([['snow']]);
  });

  it('starts the selected game from the play button', () => {
    answers();
    opened('snow');

    buttons.find((button) => button.kind === 'primary')?.onTap();

    expect(sceneStart.mock.calls).toEqual([['Snow']]);
  });
});
