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

function diffPathspec(workflow: string): string[] {
  const pathspec = workflow.match(/git diff --quiet "\$BEFORE" HEAD -- ([^;]+);/);
  if (!pathspec) throw new Error('no git diff pathspec in the changes job');
  return pathspec[1].trim().split(/\s+/);
}

describe('the paths that trigger a deploy', () => {
  const deployPaths = diffPathspec(read('.github/workflows/ci.yml'));

  it.each(listUnder(read('pnpm-workspace.yaml'), 'packages'))(
    'deploys when workspace package %s changes',
    (workspaceGlob) => {
      expect(deployPaths).toContain(workspaceGlob.replace(/\/\*$/, ''));
    },
  );

  it('deploys when the workspace list itself changes', () => {
    expect(deployPaths).toContain('pnpm-workspace.yaml');
  });

  it('deploys when the deploy workflow changes', () => {
    expect(deployPaths).toContain('.github/workflows/deploy.yml');
  });

  it('lists each path once', () => {
    expect(deployPaths.length).toBe(new Set(deployPaths).size);
  });
});
