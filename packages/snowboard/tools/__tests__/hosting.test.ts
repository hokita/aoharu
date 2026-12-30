import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

type Header = { key: string; value: string };
type HeaderRule = { source: string; headers: Header[] };

const FIREBASE_JSON = new URL('../../../../firebase.json', import.meta.url);

function headerRules(): HeaderRule[] {
  const config: { hosting: { headers?: HeaderRule[] } } = JSON.parse(
    readFileSync(FIREBASE_JSON, 'utf8'),
  );
  return config.hosting.headers ?? [];
}

function cacheControl(source: string) {
  return headerRules()
    .find((rule) => rule.source === source)
    ?.headers.find((header) => header.key === 'Cache-Control')?.value;
}

describe('snowboard hosting', () => {
  it.each(['/snowboard/', '/snowboard/index.html'])(
    'makes browsers revalidate the page at %s on every load',
    (source) => {
      expect(cacheControl(source)).toBe('no-cache');
    },
  );

  it('leaves the hashed assets and versioned models on the default cache', () => {
    expect(headerRules().map((rule) => rule.source)).toEqual([
      '/snowboard/',
      '/snowboard/index.html',
    ]);
  });
});
