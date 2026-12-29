import { describe, expect, it } from 'vitest';

import { preparePage } from '../../tools/harness/page';

describe('preparePage', () => {
  it('renders with motion on whatever the machine’s Reduce Motion setting', async () => {
    const sent: [string, Record<string, unknown> | undefined][] = [];
    await preparePage(
      {
        send: async (method, params) => {
          sent.push([method, params]);
          return {};
        },
      },
      { width: 420, height: 912, deviceScaleFactor: 2, mobile: true },
    );
    expect(sent).toContainEqual([
      'Emulation.setEmulatedMedia',
      { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] },
    ]);
  });
});
