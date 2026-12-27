import { STAGE_NAMES } from '@aoharu/life-core';
import { describe, expect, it } from 'vitest';
import { drawBackdrop } from '../ui/lifeBackdrop';

function recordingScene(): { scene: unknown; calls: string[] } {
  const calls: string[] = [];
  const graphics = new Proxy(
    {},
    {
      get:
        () =>
        (...args: unknown[]) => {
          calls.push(args.map((a) => JSON.stringify(a)).join(','));
          return graphics;
        },
    },
  );

  return { scene: { add: { graphics: () => graphics } }, calls };
}

describe('drawBackdrop', () => {
  it('draws a different scene for 高校1年 than for 社会人', () => {
    const school = recordingScene();
    const city = recordingScene();

    drawBackdrop(school.scene as Parameters<typeof drawBackdrop>[0], 0);
    drawBackdrop(city.scene as Parameters<typeof drawBackdrop>[0], 4);

    expect(city.calls).not.toEqual(school.calls);
  });

  it('draws the same picture every time', () => {
    const first = recordingScene();
    const second = recordingScene();

    drawBackdrop(first.scene as Parameters<typeof drawBackdrop>[0], 4);
    drawBackdrop(second.scene as Parameters<typeof drawBackdrop>[0], 4);

    expect(second.calls).toEqual(first.calls);
  });

  it('draws every stage without reaching past the table', () => {
    for (let stage = 0; stage < STAGE_NAMES.length; stage++) {
      const { scene, calls } = recordingScene();

      drawBackdrop(scene as Parameters<typeof drawBackdrop>[0], stage);

      expect(calls.length).toBeGreaterThan(0);
    }
  });
});
