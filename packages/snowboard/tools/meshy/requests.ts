import { MOTIONS } from './motions.ts';
import type { Step } from './plan.ts';

const RIDER_HEIGHT_METERS = 1.66;
const RIDER_TRIANGLES = 24000;

const CHARACTER_CROPS = ['front', 'side', 'back'] as const;
const BOARD_CROPS = ['deck', 'base'] as const;
const FACE_CROPS = ['face_front', 'face_three_quarter', 'face_side'] as const;
const CANONICAL_FACE_CROPS = ['face_front', 'face_side'] as const;
const V2_CHARACTER_CROPS = ['v2_front', 'v2_side', 'v2_back'] as const;
const V2_FACE_CROPS = ['v2_face_front', 'v2_face_side', 'v2_face_back'] as const;
const V2_CHARACTER_AND_FACE_CROPS = [...V2_CHARACTER_CROPS, 'v2_face_front'] as const;
const V2_GOAL_HEAD_CROPS = [
  'v2_face_front',
  'v2_face_three_quarter',
  'v2_face_side',
  'v2_face_back',
] as const;
const V2_HAIR_CROPS = [
  'v2_hair_front',
  'v2_hair_three_quarter',
  'v2_hair_side',
  'v2_hair_back',
] as const;
const FACE_WEIGHTED_HEAD = 'raw/v2/head.uv.glb';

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
  model?: string;
  body: (inputs: {
    images: string[];
    model: string;
    taskId: (step: string) => string;
  }) => Record<string, unknown>;
  downloads: Download[];
};

export function stepName(step: Step): string {
  return 'clip' in step ? `${step.kind}:${step.clip}` : step.kind;
}

function retextureRequest(crops: readonly string[], file: string): StepRequest {
  return {
    endpoint: '/retexture',
    crops,
    body: ({ images, taskId }) => ({
      input_task_id: taskId('v2-character'),
      multiview_image_urls: images,
      texture_model: GENERATION.texture_model,
      uv_mode: 'preserve',
      enable_pbr: true,
      texture_resolution: '4k',
      target_formats: GENERATION.target_formats,
    }),
    downloads: [{ source: 'model_urls.glb', file }],
  };
}

function rigRequest(character: string, file: string): StepRequest {
  return {
    endpoint: '/rigging',
    crops: [],
    body: ({ taskId }) => ({
      input_task_id: taskId(character),
      height_meters: RIDER_HEIGHT_METERS,
      skeleton_template: 'mixamo',
      include_fingers: false,
    }),
    downloads: [{ source: 'rigged_character_glb_url', file }],
  };
}

function animateRequest(rig: string, clip: string, file: string): StepRequest {
  return {
    endpoint: '/animations',
    crops: [],
    body: ({ taskId }) => ({ rig_task_id: taskId(rig), motion_task_id: taskId(`motion:${clip}`) }),
    downloads: [{ source: 'animation_glb_url', file }],
  };
}

function rigCheckRequest(character: string): StepRequest {
  return {
    endpoint: '/rigging/check',
    crops: [],
    body: ({ taskId }) => ({ input_task_id: taskId(character) }),
    downloads: [],
  };
}

function rawGeneration(
  crops: readonly string[],
  file: string,
  extra: Record<string, unknown>,
): StepRequest {
  return {
    endpoint: '/multi-image-to-3d',
    crops,
    body: ({ images }) => ({
      ai_model: GENERATION.ai_model,
      texture_model: GENERATION.texture_model,
      texture_resolution: GENERATION.texture_resolution,
      target_formats: GENERATION.target_formats,
      should_remesh: false,
      image_urls: images,
      enable_pbr: true,
      ...extra,
    }),
    downloads: [{ source: 'model_urls.glb', file }],
  };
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
      return rawGeneration(CANONICAL_FACE_CROPS, 'raw/head-2.glb', {});
    case 'rig-check':
      return rigCheckRequest('character');
    case 'rig':
      return rigRequest('character', 'raw/character.rigged.glb');
    case 'motion':
      return {
        endpoint: '/text-to-motion',
        crops: [],
        body: () => ({ ...MOTIONS[step.clip], mode: 'prime' }),
        downloads: [],
      };
    case 'animate':
      return animateRequest('rig', step.clip, `raw/clips/${step.clip}.glb`);
    case 'v2-character':
      return rawGeneration(V2_CHARACTER_CROPS, 'raw/v2/character.glb', { pose_mode: 'a-pose' });
    case 'v2-head':
      return rawGeneration(V2_FACE_CROPS, 'raw/v2/head.glb', {});
    case 'v2-hair':
      return rawGeneration(V2_HAIR_CROPS, 'raw/v2/hair.glb', {});
    case 'v2-rig-check':
      return rigCheckRequest('v2-character');
    case 'v2-remesh':
      return {
        endpoint: '/remesh',
        crops: [],
        body: ({ taskId }) => ({
          input_task_id: taskId('v2-character'),
          target_polycount: RIDER_TRIANGLES,
          topology: 'triangle',
          target_formats: ['glb'],
        }),
        downloads: [{ source: 'model_urls.glb', file: 'raw/v2/character.remeshed.glb' }],
      };
    case 'v2-retexture':
      return retextureRequest(V2_CHARACTER_CROPS, 'raw/v2/character.retexture.glb');
    case 'v2-retexture-face':
      return retextureRequest(V2_CHARACTER_AND_FACE_CROPS, 'raw/v2/character.retexture-face.glb');
    case 'v2-retexture-head':
      return {
        endpoint: '/retexture',
        crops: V2_GOAL_HEAD_CROPS,
        model: FACE_WEIGHTED_HEAD,
        body: ({ images, model }) => ({
          model_url: model,
          multiview_image_urls: images,
          texture_model: GENERATION.texture_model,
          uv_mode: 'preserve',
          enable_pbr: true,
          texture_resolution: '4k',
          target_formats: GENERATION.target_formats,
        }),
        downloads: [{ source: 'model_urls.glb', file: 'raw/v2/head.retexture.glb' }],
      };
    case 'v2-rig':
      return rigRequest('v2-remesh', 'raw/v2/character.rigged.glb');
    case 'v2-animate':
      return animateRequest('v2-rig', step.clip, `raw/v2/clips/${step.clip}.glb`);
  }
}
