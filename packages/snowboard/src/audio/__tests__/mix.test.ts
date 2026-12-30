import { describe, expect, it } from 'vitest';

import { decibels, peakOf, rmsOf } from '../mix.ts';

const pair = (left: number[], right: number[]) => ({
  left: Float32Array.from(left),
  right: Float32Array.from(right),
});

describe('levels', () => {
  it('finds the loudest sample on either side', () => {
    expect(peakOf(pair([0.1, -0.5], [0.3, 0.2]))).toBeCloseTo(0.5);
  });

  it('measures the RMS of both channels together', () => {
    expect(rmsOf(pair([1, -1], [1, -1]))).toBeCloseTo(1);
    expect(rmsOf(pair([1, 1], [0, 0]))).toBeCloseTo(Math.SQRT1_2);
  });

  it('converts to decibels full scale', () => {
    expect(decibels(1)).toBe(0);
    expect(decibels(0.5)).toBeCloseTo(-6.02, 2);
  });
});
