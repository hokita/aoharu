import { describe, expect, it } from 'vitest';

import type { FinishedTask, Meshy } from '../meshy/client.ts';
import { type CallRecord, emptyManifest, type Manifest, recordCall } from '../meshy/manifest.ts';
import { runStep, type StepFiles } from '../meshy/step.ts';

type Created = { path: string; body: Record<string, unknown> };

function fakeMeshy(output: unknown, credits: number) {
  const created: Created[] = [];
  const balances = [500, 500 - credits];
  const meshy: Meshy = {
    balance: async () => balances.shift() ?? 0,
    create: async (path, body) => {
      created.push({ path, body });
      return `task-${created.length}`;
    },
    waitFor: async (id): Promise<FinishedTask> => ({
      id,
      status: 'SUCCEEDED',
      consumedCredits: credits,
      output,
    }),
    download: async () => new Uint8Array([7, 7]),
  };
  return { meshy, created };
}

function memoryFiles() {
  const written = new Map<string, Uint8Array>();
  const files: StepFiles = {
    readCrop: async (name) => new TextEncoder().encode(name),
    write: async (path, bytes) => {
      written.set(path, bytes);
    },
  };
  return { files, written };
}

const now = () => new Date('2026-12-30T01:02:03.000Z');
const log = () => {};
const save = async () => {};

function done(step: string, taskId: string, credits = 0): CallRecord {
  return {
    step,
    endpoint: '/x',
    taskId,
    request: {},
    answer: null,
    status: 'SUCCEEDED',
    consumedCredits: credits,
    balanceBefore: 0,
    balanceAfter: 0,
    finishedAt: '2026-12-30T00:00:00.000Z',
    retrieved: true,
    outputs: [],
  };
}

function withCalls(...calls: CallRecord[]): Manifest {
  return calls.reduce(recordCall, emptyManifest());
}

describe('runStep', () => {
  it('generates the character from three crops and records what it cost', async () => {
    const { meshy, created } = fakeMeshy(
      { model_urls: { glb: 'https://assets.meshy.ai/c.glb' } },
      30,
    );
    const { files, written } = memoryFiles();
    const manifest = await runStep(
      { kind: 'character' },
      { meshy, files, manifest: emptyManifest(), now, log, save },
    );

    expect(created[0]?.path).toBe('/multi-image-to-3d');
    expect(created[0]?.body).toMatchObject({
      ai_model: 'meshy-7.5',
      texture_model: 'meshy-7',
      should_remesh: true,
      topology: 'triangle',
      target_polycount: 30000,
      pose_mode: 'a-pose',
    });
    const images = created[0]?.body.image_urls;
    expect(Array.isArray(images) && images.length).toBe(3);
    expect(String(Array.isArray(images) && images[0])).toMatch(/^data:image\/png;base64,/);

    const call = manifest.calls[0];
    expect(call).toMatchObject({
      step: 'character',
      taskId: 'task-1',
      consumedCredits: 30,
      balanceBefore: 500,
      balanceAfter: 470,
      finishedAt: '2026-12-30T01:02:03.000Z',
    });
    expect(JSON.stringify(call?.request)).not.toContain('base64');
    expect(call?.request.image_urls).toEqual([
      { file: 'crops/front.png', sha256: expect.stringMatching(/^[0-9a-f]{64}$/) },
      { file: 'crops/side.png', sha256: expect.stringMatching(/^[0-9a-f]{64}$/) },
      { file: 'crops/back.png', sha256: expect.stringMatching(/^[0-9a-f]{64}$/) },
    ]);
    expect(call?.outputs).toEqual([
      { source: 'model_urls.glb', file: 'raw/character.glb', sha256: expect.any(String), bytes: 2 },
    ]);
    expect(written.get('raw/character.glb')).toEqual(new Uint8Array([7, 7]));
  });

  it('refuses a call that would pass the cap before creating anything', async () => {
    const { meshy, created } = fakeMeshy({}, 30);
    const { files } = memoryFiles();
    const spent = withCalls(done('character', 'c', 180));
    await expect(
      runStep({ kind: 'board' }, { meshy, files, manifest: spent, now, log, save }),
    ).rejects.toThrow('over the 200 build cap');
    expect(created).toEqual([]);
  });

  it('generates the head from the three face sheet views, outside the spent build budget', async () => {
    const { meshy, created } = fakeMeshy(
      { model_urls: { glb: 'https://assets.meshy.ai/h.glb' } },
      30,
    );
    const { files, written } = memoryFiles();
    const built = withCalls(done('character', 'c', 144));
    const manifest = await runStep(
      { kind: 'head' },
      { meshy, files, manifest: built, now, log, save },
    );

    expect(created[0]?.path).toBe('/multi-image-to-3d');
    expect(created[0]?.body).toMatchObject({ ai_model: 'meshy-7.5', texture_resolution: '2k' });
    expect(created[0]?.body).not.toHaveProperty('pose_mode');
    expect(manifest.calls[1]?.request.image_urls).toEqual([
      { file: 'crops/face_front.png', sha256: expect.any(String) },
      { file: 'crops/face_three_quarter.png', sha256: expect.any(String) },
      { file: 'crops/face_side.png', sha256: expect.any(String) },
    ]);
    expect(written.get('raw/head.glb')).toEqual(new Uint8Array([7, 7]));
  });

  it('makes the second head attempt from the front and side views only, without remeshing', async () => {
    const { meshy, created } = fakeMeshy(
      { model_urls: { glb: 'https://assets.meshy.ai/h.glb' } },
      30,
    );
    const { files, written } = memoryFiles();
    const first = withCalls(done('character', 'c', 144), done('head', 'h1', 30));
    const manifest = await runStep(
      { kind: 'head-2' },
      { meshy, files, manifest: first, now, log, save },
    );
    expect(created[0]?.body).toMatchObject({ ai_model: 'meshy-7.5', should_remesh: false });
    expect(created[0]?.body).not.toHaveProperty('target_polycount');
    expect(manifest.calls[2]?.request.image_urls).toEqual([
      { file: 'crops/face_front.png', sha256: expect.any(String) },
      { file: 'crops/face_side.png', sha256: expect.any(String) },
    ]);
    expect(written.get('raw/head-2.glb')).toEqual(new Uint8Array([7, 7]));
  });

  it('refuses a third head attempt before creating anything', async () => {
    const { meshy, created } = fakeMeshy({}, 30);
    const { files } = memoryFiles();
    const twice = withCalls(done('head', 'h1', 30), done('head-2', 'h2', 30));
    await expect(
      runStep({ kind: 'head-2' }, { meshy, files, manifest: twice, now, log, save }),
    ).rejects.toThrow('over the 60 head cap');
    expect(created).toEqual([]);
  });

  it('refuses a step whose input task has not succeeded yet', async () => {
    const { meshy, created } = fakeMeshy({}, 5);
    const { files } = memoryFiles();
    await expect(
      runStep({ kind: 'rig' }, { meshy, files, manifest: emptyManifest(), now, log, save }),
    ).rejects.toThrow('run the character step first');
    expect(created).toEqual([]);
  });

  it('rigs the character task on the mixamo skeleton at the rider height', async () => {
    const { meshy, created } = fakeMeshy(
      { rigged_character_glb_url: 'https://assets.meshy.ai/r.glb', basic_animations: {} },
      5,
    );
    const { files, written } = memoryFiles();
    await runStep(
      { kind: 'rig' },
      { meshy, files, manifest: withCalls(done('character', 'c1')), now, log, save },
    );
    expect(created[0]).toEqual({
      path: '/rigging',
      body: {
        input_task_id: 'c1',
        height_meters: 1.66,
        skeleton_template: 'mixamo',
        include_fingers: false,
      },
    });
    expect(written.has('raw/character.rigged.glb')).toBe(true);
  });

  it('keeps the rigging check answer in the manifest', async () => {
    const { meshy } = fakeMeshy({ riggable: true, animation_type: 'biped' }, 1);
    const { files } = memoryFiles();
    const manifest = await runStep(
      { kind: 'rig-check' },
      { meshy, files, manifest: withCalls(done('character', 'c1')), now, log, save },
    );
    expect(manifest.calls.at(-1)?.answer).toEqual({ riggable: true, animation_type: 'biped' });
  });

  it('asks Text to Motion for the clip with its prompt in prime mode', async () => {
    const { meshy, created } = fakeMeshy({ motion_url: 'https://assets.meshy.ai/m.fbx' }, 10);
    const { files } = memoryFiles();
    const manifest = await runStep(
      { kind: 'motion', clip: 'jump' },
      { meshy, files, manifest: emptyManifest(), now, log, save },
    );
    expect(created[0]?.path).toBe('/text-to-motion');
    expect(created[0]?.body).toMatchObject({ mode: 'prime', duration: 2 });
    expect(String(created[0]?.body.prompt)).toContain('springs straight up');
    expect(manifest.calls[0]?.step).toBe('motion:jump');
  });

  it('plays a motion on the rig and keeps the animated GLB under the clip name', async () => {
    const { meshy, created } = fakeMeshy({ animation_glb_url: 'https://assets.meshy.ai/a.glb' }, 3);
    const { files, written } = memoryFiles();
    const manifest = withCalls(done('rig', 'r1'), done('motion:fall', 'm1'));
    await runStep({ kind: 'animate', clip: 'fall' }, { meshy, files, manifest, now, log, save });
    expect(created[0]).toEqual({
      path: '/animations',
      body: { rig_task_id: 'r1', motion_task_id: 'm1' },
    });
    expect(written.has('raw/clips/fall.glb')).toBe(true);
  });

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

  it('remeshes the remade character under the rigging limit, keeping its texture', async () => {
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
        target_polycount: 50000,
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

  it('generates the board from its top and bottom views', async () => {
    const { meshy, created } = fakeMeshy(
      { model_urls: { glb: 'https://assets.meshy.ai/b.glb' } },
      30,
    );
    const { files, written } = memoryFiles();
    await runStep({ kind: 'board' }, { meshy, files, manifest: emptyManifest(), now, log, save });
    expect(created[0]?.body).toMatchObject({ target_polycount: 4000, ai_model: 'meshy-7.5' });
    const images = created[0]?.body.image_urls;
    expect(Array.isArray(images) && images.length).toBe(2);
    expect(written.has('raw/board.glb')).toBe(true);
  });

  it('saves the task id and its credits before downloading, so a failed download keeps them', async () => {
    const { meshy } = fakeMeshy({ model_urls: { glb: 'https://assets.meshy.ai/c.glb' } }, 30);
    const failing: Meshy = {
      ...meshy,
      download: async () => {
        throw new Error('download failed');
      },
    };
    const { files } = memoryFiles();
    const saved: Manifest[] = [];
    await expect(
      runStep(
        { kind: 'character' },
        {
          meshy: failing,
          files,
          manifest: emptyManifest(),
          now,
          log,
          save: async (m) => {
            saved.push(m);
          },
        },
      ),
    ).rejects.toThrow('download failed');
    expect(saved.at(-1)?.calls).toEqual([
      expect.objectContaining({
        step: 'character',
        taskId: 'task-1',
        status: 'SUCCEEDED',
        consumedCredits: 30,
        balanceBefore: 500,
        balanceAfter: null,
        retrieved: false,
        outputs: [],
      }),
    ]);
  });

  it('resumes the downloads of a paid task without creating a new one', async () => {
    const { meshy, created } = fakeMeshy(
      { model_urls: { glb: 'https://assets.meshy.ai/c.glb' } },
      30,
    );
    const asked: string[] = [];
    const watching: Meshy = {
      ...meshy,
      waitFor: async (id) => {
        asked.push(id);
        return meshy.waitFor(id);
      },
    };
    const { files, written } = memoryFiles();
    const pending: CallRecord = {
      ...done('character', 'task-9', 30),
      balanceBefore: 600,
      balanceAfter: null,
      retrieved: false,
    };
    const manifest = await runStep(
      { kind: 'character' },
      { meshy: watching, files, manifest: withCalls(pending), now, log, save },
    );
    expect(created).toEqual([]);
    expect(asked).toEqual(['task-9']);
    expect(written.get('raw/character.glb')).toEqual(new Uint8Array([7, 7]));
    expect(manifest.calls).toEqual([
      expect.objectContaining({
        taskId: 'task-9',
        consumedCredits: 30,
        balanceBefore: 600,
        retrieved: true,
        outputs: [expect.objectContaining({ file: 'raw/character.glb', bytes: 2 })],
      }),
    ]);
  });
});
