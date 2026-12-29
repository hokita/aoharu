import { describe, expect, it } from 'vitest';

import { lookFor } from '../snow3d/look';

describe('lookFor', () => {
  it('shows the stage 1 look only with ?debug=true', () => {
    expect(lookFor('?debug=true')).toBe('stage1');
    expect(lookFor('?s=snow-run&debug=true')).toBe('stage1');
    expect(lookFor('')).toBe('current');
    expect(lookFor('?debug=1')).toBe('current');
  });
});
