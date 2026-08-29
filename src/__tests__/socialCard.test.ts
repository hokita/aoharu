import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

// LINE (and every other chat app) fetches the page with a crawler that does not
// run JavaScript, so the card has to come from tags that are already in the
// static index.html — nothing Phaser sets at runtime is ever seen.
const root = join(import.meta.dirname, '..', '..');
const html = readFileSync(join(root, 'index.html'), 'utf8');

function metaContent(property: string): string | undefined {
  const tag = new RegExp(
    `<meta[^>]*(?:property|name)="${property}"[^>]*content="([^"]*)"`,
    'i',
  ).exec(html);
  return tag?.[1];
}

describe('link preview card', () => {
  it('names the game and says what it is', () => {
    expect(metaContent('og:title')).toBeTruthy();
    expect(metaContent('og:description')).toBeTruthy();
    expect(metaContent('og:type')).toBe('website');
  });

  // A crawler resolves og:image against nothing — a relative path is the
  // classic reason a card renders as a bare title with no picture.
  it('points at the image and the page with absolute https URLs', () => {
    expect(metaContent('og:image')).toMatch(/^https:\/\//);
    expect(metaContent('og:url')).toMatch(/^https:\/\//);
  });

  // LINE renders JPEG and PNG. It does not render the WebP the menu uses, so
  // the card needs its own copy in a format the crawler will decode.
  it('serves the image in a format LINE decodes', () => {
    const image = metaContent('og:image') ?? '';
    expect(image).toMatch(/\.(jpg|jpeg|png)$/);

    const file = join(root, 'public', new URL(image).pathname);
    expect(existsSync(file)).toBe(true);
  });

  // Declaring the size lets LINE lay out the big card on first fetch instead
  // of falling back to the small thumbnail while it downloads the image.
  it('declares the image size so the card renders large', () => {
    expect(metaContent('og:image:width')).toBe('1200');
    expect(metaContent('og:image:height')).toBe('630');
  });
});
