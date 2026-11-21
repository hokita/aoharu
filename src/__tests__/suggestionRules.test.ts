import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import { STAGE_NAMES, TIERS } from '../core/life/board';

const rules = readFileSync(new URL('../../firestore.rules', import.meta.url), 'utf8');

describe('firestore.rules / STAGE_NAMES / TIERS', () => {
  it('lists every board stage as a quoted literal in isValidSuggestion', () => {
    for (const stage of STAGE_NAMES) {
      expect(rules).toContain(`'${stage}'`);
    }
  });

  it('lists every tier as a quoted literal in isValidSuggestion', () => {
    for (const tier of TIERS) {
      expect(rules).toContain(`'${tier}'`);
    }
  });
});
