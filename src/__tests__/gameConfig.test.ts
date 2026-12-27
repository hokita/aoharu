import phaserPackage from 'phaser/package.json' with { type: 'json' };
import { describe, expect, it } from 'vitest';
import { HEIGHT, WIDTH } from '../gameConfig';

describe('game canvas', () => {
  it('is portrait', () => {
    expect(HEIGHT).toBeGreaterThan(WIDTH);
  });

  it('matches an iPhone aspect ratio', () => {
    expect(WIDTH / HEIGHT).toBeCloseTo(0.461, 2);
  });
});

describe('the engine', () => {
  it('is Phaser 4', () => {
    expect(phaserPackage.version.startsWith('4.')).toBe(true);
  });
});
