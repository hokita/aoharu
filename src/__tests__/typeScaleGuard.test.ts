import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

const SRC = new URL('..', import.meta.url).pathname;
const SCALE_FILE = 'ui/typeScale.ts';

function sources(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === '__tests__' ? [] : sources(path);
    return entry.name.endsWith('.ts') ? [path] : [];
  });
}

function offending(pattern: RegExp): string[] {
  return sources(SRC).flatMap((path) => {
    const file = relative(SRC, path);
    if (file === SCALE_FILE) return [];
    return readFileSync(path, 'utf8')
      .split('\n')
      .flatMap((line, index) =>
        pattern.test(line) ? [`${file}:${index + 1}: ${line.trim()}`] : [],
      );
  });
}

describe('font sizes', () => {
  it('reach text only through px()', () => {
    expect(offending(/fontSize:\s*(?!px\(|TYPE\.)['"`\d$]/)).toEqual([]);
  });

  it('are never spelled as pixel strings outside the scale', () => {
    expect(offending(/\$\{[^}]+\}px|['"]\d+px['"]/)).toEqual([]);
  });

  it('are never set from a number literal', () => {
    expect(offending(/setFontSize\(\d/)).toEqual([]);
  });
});

describe('text shadows', () => {
  it('are left to the Bird reward ceremony, a play-field effect', () => {
    expect(
      offending(/setShadow\(/).filter((hit) => !hit.startsWith('ui/birdOverlays.ts:')),
    ).toEqual([]);
  });
});
