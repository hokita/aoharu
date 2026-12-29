import type { TrickTone } from '../core/snow/tricks';
import { TYPE, type TypeStep } from './typeScale';

export const DISTANCE_HUD_Y = 70;
export const DEBUG_HUD_Y = DISTANCE_HUD_Y + 36;
export const TRICK_HUD_Y = DISTANCE_HUD_Y + 70;

export interface TrickHudLook {
  size: TypeStep;
  color: string;
}

const LANDABLE: TrickHudLook = { size: TYPE.title, color: '#f5c242' };
const TURNING: TrickHudLook = { size: TYPE.label, color: '#ffffff' };

export function trickHudLook(tone: TrickTone): TrickHudLook {
  return tone === 'turning' ? TURNING : LANDABLE;
}
