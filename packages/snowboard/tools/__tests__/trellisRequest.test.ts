import { describe, expect, it } from 'vitest';

import {
  ENDPOINT_PARAMETERS,
  GENERATE_SETTINGS,
  generatePayload,
  schemaProblems,
} from '../trellis/request.ts';

const image = {
  path: '/tmp/gradio/abc/front.png',
  meta: { _type: 'gradio.FileData' as const },
  orig_name: 'front.png',
};

function infoWith(names: string[]) {
  return {
    named_endpoints: {
      '/generate_glb': { parameters: names.map((parameter_name) => ({ parameter_name })) },
    },
  };
}

describe('generatePayload', () => {
  it('lists the image then every setting in the endpoint order', () => {
    const payload = generatePayload(image, GENERATE_SETTINGS);
    expect(payload).toHaveLength(ENDPOINT_PARAMETERS.length);
    expect(payload[0]).toBe(image);
    expect(payload[ENDPOINT_PARAMETERS.indexOf('seed')]).toBe(GENERATE_SETTINGS.seed);
    expect(payload.at(-2)).toBe(100_000);
    expect(payload.at(-1)).toBe(2048);
  });

  it('asks for the cheapest raw mesh the Space allows at full texture size', () => {
    expect(GENERATE_SETTINGS.resolution).toBe('1024');
    expect(GENERATE_SETTINGS.decimation_target).toBe(100_000);
  });
});

describe('schemaProblems', () => {
  it('accepts the endpoint as published', () => {
    expect(schemaProblems(infoWith([...ENDPOINT_PARAMETERS]))).toEqual([]);
  });

  it('reports a missing endpoint', () => {
    expect(schemaProblems({ named_endpoints: {} })).toEqual([
      'the Space has no /generate_glb endpoint any more',
    ]);
  });

  it('reports changed parameters before any quota is spent', () => {
    const changed = [...ENDPOINT_PARAMETERS.slice(0, -1), 'texture_px'];
    expect(schemaProblems(infoWith(changed))).toEqual([
      '/generate_glb parameters changed: expected image, seed, resolution, ss_guidance_strength, ss_guidance_rescale, ss_sampling_steps, ss_rescale_t, shape_slat_guidance_strength, shape_slat_guidance_rescale, shape_slat_sampling_steps, shape_slat_rescale_t, tex_slat_guidance_strength, tex_slat_guidance_rescale, tex_slat_sampling_steps, tex_slat_rescale_t, decimation_target, texture_size; got image, seed, resolution, ss_guidance_strength, ss_guidance_rescale, ss_sampling_steps, ss_rescale_t, shape_slat_guidance_strength, shape_slat_guidance_rescale, shape_slat_sampling_steps, shape_slat_rescale_t, tex_slat_guidance_strength, tex_slat_guidance_rescale, tex_slat_sampling_steps, tex_slat_rescale_t, decimation_target, texture_px',
    ]);
  });

  it('rejects a body that is not an API description', () => {
    expect(schemaProblems('<html>')).toEqual(['the Space did not return an API description']);
  });
});
