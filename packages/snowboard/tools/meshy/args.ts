import { CLIPS, type Clip, type Step } from './plan.ts';

const SINGLE = [
  'character',
  'board',
  'head',
  'head-2',
  'rig-check',
  'rig',
  'v2-character',
  'v2-head',
  'v2-hair',
  'v2-rig-check',
  'v2-rig',
  'v2-remesh',
  'v2-retexture',
  'v2-retexture-face',
  'v2-retexture-head',
] as const;
const PER_CLIP = ['motion', 'animate', 'v2-animate'] as const;

const USAGE = `step must be one of ${[...SINGLE, ...PER_CLIP.map((kind) => `${kind}:<${CLIPS.join('|')}>`)].join(', ')}`;

function isClip(value: string): value is Clip {
  return CLIPS.some((clip) => clip === value);
}

export function parseStep(arg: string): Step {
  const single = SINGLE.find((kind) => kind === arg);
  if (single) return { kind: single };
  const [kind, clip = ''] = arg.split(':');
  const perClip = PER_CLIP.find((k) => k === kind);
  if (perClip && isClip(clip)) return { kind: perClip, clip };
  throw new Error(USAGE);
}
