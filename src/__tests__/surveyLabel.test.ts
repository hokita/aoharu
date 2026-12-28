import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { MENU_LINKS } from '../ui/menuPlates';
import { SURVEY_LABEL } from '../ui/menuStyle';

const page = readFileSync(new URL('../../survey.html', import.meta.url), 'utf8');

describe('SURVEY_LABEL', () => {
  it('says the button sends an idea for an event, not an event itself', () => {
    expect(SURVEY_LABEL).toBe('イベントのアイデアをおくる');
  });

  it('names the survey page after the words of the menu link that opens it', () => {
    const link = MENU_LINKS.find((entry) => 'href' in entry.target);
    expect(link && SURVEY_LABEL.endsWith(link.label)).toBe(true);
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
