import { describe, expect, it } from 'vitest';

import { parseStep } from '../meshy/args.ts';
import { BUDGETS, budgetOf, stepCost } from '../meshy/plan.ts';
import { CapError, runStep } from '../meshy/step.ts';
import { done, fakeMeshy, log, memoryFiles, now, save, withCalls } from './meshyFakes.ts';

const GLB = { model_urls: { glb: 'https://assets.meshy.ai/t.glb' } };

describe('the rider retexture step', () => {
  it('retextures the remade character at 4K from the body sheets, keeping its UVs', async () => {
    const { meshy, created } = fakeMeshy(GLB, 10);
    const { files, written } = memoryFiles();
    const manifest = withCalls(done('v2-character', 'c2'));
    await runStep({ kind: 'v2-retexture' }, { meshy, files, manifest, now, log, save });
    expect(created[0]?.path).toBe('/retexture');
    expect(created[0]?.body).toMatchObject({
      input_task_id: 'c2',
      texture_model: 'meshy-7',
      uv_mode: 'preserve',
      enable_pbr: true,
      texture_resolution: '4k',
      target_formats: ['glb'],
    });
    expect(created[0]?.body.multiview_image_urls).toHaveLength(3);
    expect(written.get('raw/v2/character.retexture.glb')).toEqual(new Uint8Array([7, 7]));
  });

  it('records the sheets by file, never as inline images', async () => {
    const { meshy } = fakeMeshy(GLB, 10);
    const { files } = memoryFiles();
    const manifest = await runStep(
      { kind: 'v2-retexture' },
      { meshy, files, manifest: withCalls(done('v2-character', 'c2')), now, log, save },
    );
    expect(manifest.calls.at(-1)?.request.multiview_image_urls).toEqual([
      { file: 'crops/v2_front.png', sha256: expect.any(String) },
      { file: 'crops/v2_side.png', sha256: expect.any(String) },
      { file: 'crops/v2_back.png', sha256: expect.any(String) },
    ]);
  });

  it('costs 10 credits from its own 30-credit cap, three tries at most', async () => {
    expect(parseStep('v2-retexture')).toEqual({ kind: 'v2-retexture' });
    expect(stepCost({ kind: 'v2-retexture' })).toBe(10);
    expect(budgetOf('v2-retexture')).toBe('texture');
    expect(BUDGETS.texture).toBe(30);
    const { meshy } = fakeMeshy(GLB, 10);
    const { files } = memoryFiles();
    const tried = withCalls(
      done('v2-character', 'c2'),
      done('v2-retexture', 't1', 10),
      done('v2-retexture', 't2', 10),
      done('v2-retexture', 't3', 10),
    );
    await expect(
      runStep({ kind: 'v2-retexture' }, { meshy, files, manifest: tried, now, log, save }),
    ).rejects.toBeInstanceOf(CapError);
  });
});

describe('the rider retexture step with the face sheet', () => {
  it('retextures the remade character from the body sheets and the face sheet front, body front first', async () => {
    const { meshy, created } = fakeMeshy(GLB, 10);
    const { files, written } = memoryFiles();
    const manifest = await runStep(
      { kind: 'v2-retexture-face' },
      { meshy, files, manifest: withCalls(done('v2-character', 'c2')), now, log, save },
    );
    expect(created[0]?.path).toBe('/retexture');
    expect(created[0]?.body).toMatchObject({
      input_task_id: 'c2',
      texture_model: 'meshy-7',
      uv_mode: 'preserve',
      enable_pbr: true,
      texture_resolution: '4k',
      target_formats: ['glb'],
    });
    expect(manifest.calls.at(-1)?.request.multiview_image_urls).toEqual([
      { file: 'crops/v2_front.png', sha256: expect.any(String) },
      { file: 'crops/v2_side.png', sha256: expect.any(String) },
      { file: 'crops/v2_back.png', sha256: expect.any(String) },
      { file: 'crops/v2_face_front.png', sha256: expect.any(String) },
    ]);
    expect(written.get('raw/v2/character.retexture-face.glb')).toEqual(new Uint8Array([7, 7]));
  });

  it('costs 10 credits from the texture cap', () => {
    expect(parseStep('v2-retexture-face')).toEqual({ kind: 'v2-retexture-face' });
    expect(stepCost({ kind: 'v2-retexture-face' })).toBe(10);
    expect(budgetOf('v2-retexture-face')).toBe('texture');
  });

  it('runs once: a second paid try is refused before any request', async () => {
    const { meshy, created } = fakeMeshy(GLB, 10);
    const { files } = memoryFiles();
    const tried = withCalls(done('v2-character', 'c2'), done('v2-retexture-face', 'f1', 10));
    await expect(
      runStep({ kind: 'v2-retexture-face' }, { meshy, files, manifest: tried, now, log, save }),
    ).rejects.toThrow(/may run 1 time/);
    expect(created).toHaveLength(0);
  });
});

describe('the head retexture step', () => {
  it('uploads the face-weighted head and keeps its UVs, front goal view first', async () => {
    const { meshy, created } = fakeMeshy(GLB, 10);
    const { files, written } = memoryFiles();
    const manifest = await runStep(
      { kind: 'v2-retexture-head' },
      { meshy, files, manifest: withCalls(), now, log, save },
    );
    expect(created[0]?.path).toBe('/retexture');
    expect(created[0]?.body).toMatchObject({
      texture_model: 'meshy-7',
      uv_mode: 'preserve',
      enable_pbr: true,
      texture_resolution: '4k',
      target_formats: ['glb'],
    });
    expect(created[0]?.body).not.toHaveProperty('input_task_id');
    expect(created[0]?.body.model_url).toBe(
      `data:model/gltf-binary;base64,${Buffer.from('raw/v2/head.uv.glb').toString('base64')}`,
    );
    expect(manifest.calls.at(-1)?.request.model_url).toEqual({
      file: 'raw/v2/head.uv.glb',
      sha256: expect.any(String),
    });
    expect(manifest.calls.at(-1)?.request.multiview_image_urls).toEqual([
      { file: 'crops/v2_face_front.png', sha256: expect.any(String) },
      { file: 'crops/v2_face_three_quarter.png', sha256: expect.any(String) },
      { file: 'crops/v2_face_side.png', sha256: expect.any(String) },
      { file: 'crops/v2_face_back.png', sha256: expect.any(String) },
    ]);
    expect(written.get('raw/v2/head.retexture.glb')).toEqual(new Uint8Array([7, 7]));
  });

  it('costs 10 credits from the texture cap and runs once', async () => {
    expect(parseStep('v2-retexture-head')).toEqual({ kind: 'v2-retexture-head' });
    expect(stepCost({ kind: 'v2-retexture-head' })).toBe(10);
    expect(budgetOf('v2-retexture-head')).toBe('texture');
    const { meshy, created } = fakeMeshy(GLB, 10);
    const { files } = memoryFiles();
    const tried = withCalls(done('v2-retexture-head', 'h1', 10));
    await expect(
      runStep({ kind: 'v2-retexture-head' }, { meshy, files, manifest: tried, now, log, save }),
    ).rejects.toThrow(/may run 1 time/);
    expect(created).toHaveLength(0);
  });
});
