import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { SURVEY_BUTTON_WIDTH } from '../ui/menuLayout';
import { SURVEY_LABEL } from '../ui/menuStyle';
import { TYPE } from '../ui/typeScale';

const LABEL_PADDING = 16;

const page = readFileSync(new URL('../../survey.html', import.meta.url), 'utf8');

describe('SURVEY_LABEL', () => {
  it('says the button sends an idea for an event, not an event itself', () => {
    expect(SURVEY_LABEL).toBe('イベントのアイデアをおくる');
  });

  it('fits on the menu button, one full-width glyph per character', () => {
    expect([...SURVEY_LABEL].length * TYPE.body).toBeLessThanOrEqual(
      SURVEY_BUTTON_WIDTH - 2 * LABEL_PADDING,
    );
  });

  it('names the survey page the same as the menu button that opens it', () => {
    expect(page).toContain(`<title>${SURVEY_LABEL}｜あおはる</title>`);
    expect(page).toContain(`<h1>${SURVEY_LABEL}</h1>`);
  });
});

const gamePage = readFileSync(new URL('../../index.html', import.meta.url), 'utf8');
const pageBackground = (html: string) => /body \{[^}]*background:\s*([^;]+);/.exec(html)?.[1];

describe('the survey page', () => {
  it('draws its text without shadows', () => {
    expect(page).not.toMatch(/text-shadow/);
  });

  it('sits on the same flat blue as the game page, not a gradient', () => {
    expect(pageBackground(page)).toBe(pageBackground(gamePage));
    expect(page).not.toMatch(/gradient\(/);
  });
});
