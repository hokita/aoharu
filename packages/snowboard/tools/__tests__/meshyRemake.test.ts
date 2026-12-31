import { describe, expect, it } from 'vitest';

import { emptyManifest } from '../meshy/manifest.ts';
import { runStep } from '../meshy/step.ts';
import { done, fakeMeshy, log, memoryFiles, now, save, withCalls } from './meshyFakes.ts';

describe('the rider remake steps', () => {
  it('remakes the character from the new full-body sheet with the latest model', async () => {
    const { meshy, created } = fakeMeshy(
      { model_urls: { glb: 'https://assets.meshy.ai/c.glb' } },
      30,
    );
    const { files, written } = memoryFiles();
    const spent = withCalls(done('character', 'c', 144), done('head-2', 'h2', 60));
    const manifest = await runStep(
      { kind: 'v2-character' },
      { meshy, files, manifest: spent, now, log, save },
    );
    expect(created[0]?.path).toBe('/multi-image-to-3d');
    expect(created[0]?.body).toMatchObject({
      ai_model: 'meshy-7.5',
      texture_resolution: '2k',
      enable_pbr: true,
      should_remesh: false,
      pose_mode: 'a-pose',
    });
    expect(manifest.calls.at(-1)?.request.image_urls).toEqual([
      { file: 'crops/v2_front.png', sha256: expect.any(String) },
      { file: 'crops/v2_side.png', sha256: expect.any(String) },
      { file: 'crops/v2_back.png', sha256: expect.any(String) },
    ]);
    expect(written.get('raw/v2/character.glb')).toEqual(new Uint8Array([7, 7]));
  });

  it('remakes the head from the new face sheet', async () => {
    const { meshy } = fakeMeshy({ model_urls: { glb: 'https://assets.meshy.ai/h.glb' } }, 30);
    const { files, written } = memoryFiles();
    const manifest = await runStep(
      { kind: 'v2-head' },
      { meshy, files, manifest: emptyManifest(), now, log, save },
    );
    expect(manifest.calls[0]?.request.image_urls).toEqual([
      { file: 'crops/v2_face_front.png', sha256: expect.any(String) },
      { file: 'crops/v2_face_side.png', sha256: expect.any(String) },
      { file: 'crops/v2_face_back.png', sha256: expect.any(String) },
    ]);
    expect(written.has('raw/v2/head.glb')).toBe(true);
  });

  it('makes a head from the four goal views cut above the collar, so no jacket comes with the hair', async () => {
    const { meshy, created } = fakeMeshy(
      { model_urls: { glb: 'https://assets.meshy.ai/h.glb' } },
      30,
    );
    const { files, written } = memoryFiles();
    const manifest = await runStep(
      { kind: 'v2-hair' },
      { meshy, files, manifest: emptyManifest(), now, log, save },
    );
    expect(created[0]?.path).toBe('/multi-image-to-3d');
    expect(created[0]?.body).toMatchObject({
      ai_model: 'meshy-7.5',
      enable_pbr: true,
      should_remesh: false,
    });
    expect(manifest.calls[0]?.request.image_urls).toEqual([
      { file: 'crops/v2_hair_front.png', sha256: expect.any(String) },
      { file: 'crops/v2_hair_three_quarter.png', sha256: expect.any(String) },
      { file: 'crops/v2_hair_side.png', sha256: expect.any(String) },
      { file: 'crops/v2_hair_back.png', sha256: expect.any(String) },
    ]);
    expect(written.has('raw/v2/hair.glb')).toBe(true);
  });

  it('remeshes the remade character straight to the rider triangle budget, keeping its texture', async () => {
    const { meshy, created } = fakeMeshy(
      { model_urls: { glb: 'https://assets.meshy.ai/m.glb' } },
      5,
    );
    const { files, written } = memoryFiles();
    const manifest = withCalls(done('v2-character', 'c2'));
    await runStep({ kind: 'v2-remesh' }, { meshy, files, manifest, now, log, save });
    expect(created[0]).toEqual({
      path: '/remesh',
      body: {
        input_task_id: 'c2',
        target_polycount: 24000,
        topology: 'triangle',
        target_formats: ['glb'],
      },
    });
    expect(written.has('raw/v2/character.remeshed.glb')).toBe(true);
  });

  it('rigs the remade character on the same mixamo skeleton', async () => {
    const { meshy, created } = fakeMeshy(
      { rigged_character_glb_url: 'https://assets.meshy.ai/r.glb' },
      5,
    );
    const { files, written } = memoryFiles();
    const manifest = withCalls(done('character', 'c1'), done('v2-remesh', 'm2'));
    await runStep({ kind: 'v2-rig' }, { meshy, files, manifest, now, log, save });
    expect(created[0]?.body).toEqual({
      input_task_id: 'm2',
      height_meters: 1.66,
      skeleton_template: 'mixamo',
      include_fingers: false,
    });
    expect(written.has('raw/v2/character.rigged.glb')).toBe(true);
  });

  it('plays the existing motion on the new rig without generating it again', async () => {
    const { meshy, created } = fakeMeshy({ animation_glb_url: 'https://assets.meshy.ai/a.glb' }, 3);
    const { files, written } = memoryFiles();
    const manifest = withCalls(done('rig', 'r1'), done('motion:jump', 'm1'), done('v2-rig', 'r2'));
    await runStep({ kind: 'v2-animate', clip: 'jump' }, { meshy, files, manifest, now, log, save });
    expect(created[0]).toEqual({
      path: '/animations',
      body: { rig_task_id: 'r2', motion_task_id: 'm1' },
    });
    expect(written.has('raw/v2/clips/jump.glb')).toBe(true);
  });
});
