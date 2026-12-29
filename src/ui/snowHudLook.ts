import type { TrickReadout, TrickTone } from '../core/snow/tricks';
import { FLOAT_STROKE_CSS, floatStrokeWidth } from './lifeChrome';
import { px, TYPE, type TypeStep } from './typeScale';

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

interface TrickText {
  setText(text: string): TrickText;
  setFontSize(size: string): TrickText;
  setStroke(color: string, width: number): TrickText;
  setColor(color: string): TrickText;
  setVisible(visible: boolean): TrickText;
}

export function trickHudPainter(text: TrickText): (readout: TrickReadout | null) => void {
  let shown: TrickReadout | null = null;
  return (readout) => {
    if (readout?.text === shown?.text && readout?.tone === shown?.tone) return;
    shown = readout;
    text.setVisible(readout !== null);
    if (readout === null) return;
    const look = trickHudLook(readout.tone);
    text
      .setText(readout.text)
      .setFontSize(px(look.size))
      .setStroke(FLOAT_STROKE_CSS, floatStrokeWidth(look.size))
      .setColor(look.color);
  };
}
