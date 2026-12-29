import type { Clip } from './plan.ts';

export type Motion = { prompt: string; duration: number };

export const MOTIONS: Record<Clip, Motion> = {
  stance: {
    prompt:
      'A snowboarder rides straight down a slope in a sideways stance, feet fixed shoulder-width apart, knees bent, arms relaxed and slightly out for balance, small weight shifts',
    duration: 4,
  },
  carve_left: {
    prompt:
      'A snowboarder with feet fixed sideways shoulder-width apart leans back onto the heels, sinks the hips low and turns, arms out for balance, then returns upright',
    duration: 3,
  },
  carve_right: {
    prompt:
      'A snowboarder with feet fixed sideways shoulder-width apart leans forward onto the toes, bends the knees deeply and turns, leading arm reaching forward, then returns upright',
    duration: 3,
  },
  jump: {
    prompt:
      'A snowboarder with both feet fixed sideways crouches, springs straight up off the snow with both feet together and tucks the knees at the top',
    duration: 2,
  },
  landing: {
    prompt:
      'A snowboarder with both feet fixed sideways lands from a jump, absorbs the impact with a deep knee bend, then rises back into a relaxed riding stance',
    duration: 2,
  },
  fall: {
    prompt:
      'A snowboarder with feet fixed sideways loses balance, falls backward onto the snow and ends sitting down',
    duration: 3,
  },
};
