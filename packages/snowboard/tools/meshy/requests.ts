import { MOTIONS } from './motions.ts';
import type { Step } from './plan.ts';

const RIDER_HEIGHT_METERS = 1.66;

const CHARACTER_CROPS = ['front', 'side', 'back'] as const;
const BOARD_CROPS = ['deck', 'base'] as const;
const FACE_CROPS = ['face_front', 'face_three_quarter', 'face_side'] as const;
const CANONICAL_FACE_CROPS = ['face_front', 'face_side'] as const;

const GENERATION = {
  ai_model: 'meshy-7.5',
  texture_model: 'meshy-7',
  texture_resolution: '2k',
  should_remesh: true,
  topology: 'triangle',
  target_formats: ['glb'],
};

type Download = { source: string; file: string };

export type StepRequest = {
  endpoint: string;
  crops: readonly string[];
  body: (inputs: { images: string[]; taskId: (step: string) => string }) => Record<string, unknown>;
  downloads: Download[];
};

export function stepName(step: Step): string {
  return 'clip' in step ? `${step.kind}:${step.clip}` : step.kind;
}

export function stepRequest(step: Step): StepRequest {
  switch (step.kind) {
    case 'character':
      return {
        endpoint: '/multi-image-to-3d',
        crops: CHARACTER_CROPS,
        body: ({ images }) => ({
          ...GENERATION,
          image_urls: images,
          enable_pbr: true,
          target_polycount: 30000,
          pose_mode: 'a-pose',
        }),
        downloads: [{ source: 'model_urls.glb', file: 'raw/character.glb' }],
      };
    case 'board':
      return {
        endpoint: '/multi-image-to-3d',
        crops: BOARD_CROPS,
        body: ({ images }) => ({ ...GENERATION, image_urls: images, target_polycount: 4000 }),
        downloads: [{ source: 'model_urls.glb', file: 'raw/board.glb' }],
      };
    case 'head':
      return {
        endpoint: '/multi-image-to-3d',
        crops: FACE_CROPS,
        body: ({ images }) => ({
          ...GENERATION,
          image_urls: images,
          enable_pbr: true,
          target_polycount: 20000,
        }),
        downloads: [{ source: 'model_urls.glb', file: 'raw/head.glb' }],
      };
    case 'head-2':
      return {
        endpoint: '/multi-image-to-3d',
        crops: CANONICAL_FACE_CROPS,
        body: ({ images }) => ({
          ai_model: GENERATION.ai_model,
          texture_model: GENERATION.texture_model,
          texture_resolution: GENERATION.texture_resolution,
          target_formats: GENERATION.target_formats,
          should_remesh: false,
          image_urls: images,
          enable_pbr: true,
        }),
        downloads: [{ source: 'model_urls.glb', file: 'raw/head-2.glb' }],
      };
    case 'rig-check':
      return {
        endpoint: '/rigging/check',
        crops: [],
        body: ({ taskId }) => ({ input_task_id: taskId('character') }),
        downloads: [],
      };
    case 'rig':
      return {
        endpoint: '/rigging',
        crops: [],
        body: ({ taskId }) => ({
          input_task_id: taskId('character'),
          height_meters: RIDER_HEIGHT_METERS,
          skeleton_template: 'mixamo',
          include_fingers: false,
        }),
        downloads: [{ source: 'rigged_character_glb_url', file: 'raw/character.rigged.glb' }],
      };
    case 'motion':
      return {
        endpoint: '/text-to-motion',
        crops: [],
        body: () => ({ ...MOTIONS[step.clip], mode: 'prime' }),
        downloads: [],
      };
    case 'animate':
      return {
        endpoint: '/animations',
        crops: [],
        body: ({ taskId }) => ({
          rig_task_id: taskId('rig'),
          motion_task_id: taskId(`motion:${step.clip}`),
        }),
        downloads: [{ source: 'animation_glb_url', file: `raw/clips/${step.clip}.glb` }],
      };
  }
}
