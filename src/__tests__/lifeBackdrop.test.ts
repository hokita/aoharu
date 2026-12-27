import { STAGE_NAMES } from '@aoharu/life-core';
import { describe, expect, it } from 'vitest';
import { type BackdropPen, drawBackdrop } from '../ui/lifeBackdrop';

function recordingScene() {
  const calls: string[] = [];
  const record = (...args: unknown[]) => {
    calls.push(args.map((a) => JSON.stringify(a)).join(','));
  };
  const pen: BackdropPen = {
    beginPath: record,
    closePath: record,
    fillCircle: record,
    fillEllipse: record,
    fillGradientStyle: record,
    fillPath: record,
    fillRect: record,
    fillRoundedRect: record,
    fillStyle: record,
    fillTriangle: record,
    lineStyle: record,
    lineTo: record,
    moveTo: record,
    strokeCircle: record,
    strokePath: record,
    strokeRect: record,
  };

  return { scene: { add: { graphics: () => pen } }, calls };
}

describe('drawBackdrop', () => {
  it('draws a different scene for 高校1年 than for 社会人', () => {
    const school = recordingScene();
    const city = recordingScene();

    drawBackdrop(school.scene, 0);
    drawBackdrop(city.scene, 4);

    expect(city.calls).not.toEqual(school.calls);
  });

  it('draws the same picture every time', () => {
    const first = recordingScene();
    const second = recordingScene();

    drawBackdrop(first.scene, 4);
    drawBackdrop(second.scene, 4);

    expect(second.calls).toEqual(first.calls);
  });

  it('draws every stage without reaching past the table', () => {
    for (let stage = 0; stage < STAGE_NAMES.length; stage++) {
      const { scene, calls } = recordingScene();

      drawBackdrop(scene, stage);

      expect(calls.length).toBeGreaterThan(0);
    }
  });
});
