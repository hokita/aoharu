export const ENDPOINT = '/generate_glb';

export const ENDPOINT_PARAMETERS = [
  'image',
  'seed',
  'resolution',
  'ss_guidance_strength',
  'ss_guidance_rescale',
  'ss_sampling_steps',
  'ss_rescale_t',
  'shape_slat_guidance_strength',
  'shape_slat_guidance_rescale',
  'shape_slat_sampling_steps',
  'shape_slat_rescale_t',
  'tex_slat_guidance_strength',
  'tex_slat_guidance_rescale',
  'tex_slat_sampling_steps',
  'tex_slat_rescale_t',
  'decimation_target',
  'texture_size',
] as const;

type SettingName = Exclude<(typeof ENDPOINT_PARAMETERS)[number], 'image'>;

export type GenerateSettings = Record<Exclude<SettingName, 'resolution'>, number> & {
  resolution: '512' | '1024' | '1536';
};

export const GENERATE_SETTINGS: GenerateSettings = {
  seed: 0,
  resolution: '1024',
  ss_guidance_strength: 7.5,
  ss_guidance_rescale: 0.7,
  ss_sampling_steps: 12,
  ss_rescale_t: 5,
  shape_slat_guidance_strength: 7.5,
  shape_slat_guidance_rescale: 0.5,
  shape_slat_sampling_steps: 12,
  shape_slat_rescale_t: 3,
  tex_slat_guidance_strength: 1,
  tex_slat_guidance_rescale: 0,
  tex_slat_sampling_steps: 12,
  tex_slat_rescale_t: 3,
  decimation_target: 100_000,
  texture_size: 2048,
};

export type FileRef = {
  path: string;
  meta: { _type: 'gradio.FileData' };
  orig_name: string;
};

export function generatePayload(image: FileRef, settings: GenerateSettings): unknown[] {
  return ENDPOINT_PARAMETERS.map((name) => (name === 'image' ? image : settings[name]));
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function parameterNames(info: unknown): string[] | null {
  if (!isRecord(info) || !isRecord(info.named_endpoints)) return null;
  const endpoint = info.named_endpoints[ENDPOINT];
  if (!isRecord(endpoint) || !Array.isArray(endpoint.parameters)) return [];
  return endpoint.parameters.map((parameter) =>
    isRecord(parameter) ? String(parameter.parameter_name) : '',
  );
}

export function schemaProblems(info: unknown): string[] {
  const names = parameterNames(info);
  if (names === null) return ['the Space did not return an API description'];
  if (names.length === 0) return [`the Space has no ${ENDPOINT} endpoint any more`];
  const expected = ENDPOINT_PARAMETERS.join(', ');
  const got = names.join(', ');
  return expected === got
    ? []
    : [`${ENDPOINT} parameters changed: expected ${expected}; got ${got}`];
}
