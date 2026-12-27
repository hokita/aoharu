import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const read = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');

function listUnder(yaml: string, key: string): string[] {
  const lines = yaml.split('\n');
  const start = lines.findIndex((line) => line.trim() === `${key}:`);
  if (start === -1) throw new Error(`no ${key}: list`);
  const indent = lines[start].search(/\S/);
  const items: string[] = [];
  for (const line of lines.slice(start + 1)) {
    if (line.trim() === '') continue;
    if (line.search(/\S/) <= indent) break;
    const item = line.trim().match(/^- '([^']+)'$/);
    if (item) items.push(item[1]);
  }
  return items;
}

describe('the deploy workflow trigger', () => {
  const deployPaths = listUnder(read('.github/workflows/deploy.yml'), 'paths');

  it.each(listUnder(read('pnpm-workspace.yaml'), 'packages'))(
    'deploys when workspace package %s changes',
    (workspaceGlob) => {
      const root = workspaceGlob.replace(/\/\*$/, '');
      expect(deployPaths).toContain(`${root}/**`);
    },
  );

  it('deploys when the workspace list itself changes', () => {
    expect(deployPaths).toContain('pnpm-workspace.yaml');
  });

  it('lists each path once', () => {
    expect(deployPaths.length).toBe(new Set(deployPaths).size);
  });
});
