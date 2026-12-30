import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import { MESHY_MANIFEST } from '../assetFiles.ts';

import {
  type CallRecord,
  emptyManifest,
  manifestJson,
  parseManifest,
  recordCall,
  spentCredits,
} from '../meshy/manifest.ts';

const call: CallRecord = {
  step: 'character',
  endpoint: '/multi-image-to-3d',
  taskId: 'task-1',
  request: { ai_model: 'meshy-7.5', image_urls: [{ file: 'crops/front.png', sha256: 'aa' }] },
  answer: null,
  status: 'SUCCEEDED',
  consumedCredits: 30,
  balanceBefore: 1000,
  balanceAfter: 970,
  finishedAt: '2026-12-30T00:00:00.000Z',
  retrieved: true,
  outputs: [{ source: 'model_urls.glb', file: 'raw/character.glb', sha256: 'bb', bytes: 4 }],
};

describe('the Meshy manifest', () => {
  it('starts empty with nothing spent', () => {
    expect(spentCredits(emptyManifest(), 'build')).toBe(0);
  });

  it("adds up the credits each budget's recorded calls consumed", () => {
    const manifest = recordCall(recordCall(emptyManifest(), call), {
      ...call,
      step: 'rig-check',
      taskId: 'task-2',
      consumedCredits: 1,
    });
    const withHead = recordCall(manifest, { ...call, step: 'head', taskId: 'task-3' });
    expect(spentCredits(withHead, 'build')).toBe(31);
    expect(spentCredits(withHead, 'head')).toBe(30);
    expect(withHead.calls.map((c) => c.taskId)).toEqual(['task-1', 'task-2', 'task-3']);
  });

  it('round-trips through JSON', () => {
    const manifest = recordCall(emptyManifest(), call);
    expect(parseManifest(JSON.parse(manifestJson(manifest, 'msy_secret')))).toEqual(manifest);
  });

  it('rejects a file that is not a manifest', () => {
    expect(() => parseManifest({ calls: 'none' })).toThrow('not a Meshy manifest');
    expect(() => parseManifest({ version: 1, calls: [{ step: 'character' }] })).toThrow(
      'not a Meshy manifest',
    );
  });

  it('refuses to write a manifest that contains the API key', () => {
    const leaked = recordCall(emptyManifest(), { ...call, request: { note: 'msy_secret' } });
    expect(() => manifestJson(leaked, 'msy_secret')).toThrow(
      'the manifest would contain the API key',
    );
  });

  it.each(['Signature=', 'Expires='])(
    'refuses to write a manifest with a signed URL (%s)',
    (mark) => {
      const signed = recordCall(emptyManifest(), {
        ...call,
        answer: { motion_url: `https://assets.meshy.ai/t/clip.fbx?${mark}abc` },
      });
      expect(() => manifestJson(signed, 'msy_secret')).toThrow(
        'the manifest would contain a signed download URL',
      );
    },
  );

  it('holds no signed download URL in the committed file', () => {
    const text = readFileSync(MESHY_MANIFEST, 'utf8');
    expect(text).not.toContain('Signature=');
    expect(text).not.toContain('Expires=');
  });
});
