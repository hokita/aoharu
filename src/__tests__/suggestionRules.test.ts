// firestore.rules hardcodes STAGE_NAMES and TIERS as string literals — rules
// cannot import TypeScript, so isValidSuggestion() spells out its own copy of
// both lists. If a sixth stage is ever added to core/life/board.ts, the form
// would offer it and sanitizeSuggestion would accept it, but Firestore would
// reject it with PERMISSION_DENIED: the player sees the generic
// 「おくれませんでした」 with nothing pointing at the real cause. This test
// reads the rules file from disk and checks it still names every value the
// client can produce, so that drift fails loudly here instead of silently in
// production.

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
