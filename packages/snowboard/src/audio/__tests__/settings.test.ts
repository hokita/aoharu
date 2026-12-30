import { describe, expect, it } from 'vitest';

import {
  DEFAULT_SETTINGS,
  isSilent,
  outputGain,
  parseSettings,
  serializeSettings,
  toggledMute,
  VOLUME_STEPS,
  withVolumeStep,
} from '../settings.ts';

describe('music settings', () => {
  it('starts at half volume, not muted', () => {
    expect(parseSettings(null)).toEqual({ volume: 0.5, muted: false });
    expect(DEFAULT_SETTINGS).toEqual({ volume: 0.5, muted: false });
  });

  it('round-trips through storage', () => {
    const settings = { volume: 0.8, muted: true };
    expect(parseSettings(serializeSettings(settings))).toEqual(settings);
  });

  it('falls back to the default for a broken stored value', () => {
    expect(parseSettings('{')).toEqual(DEFAULT_SETTINGS);
    expect(parseSettings('{"volume":"loud","muted":false}')).toEqual(DEFAULT_SETTINGS);
    expect(parseSettings('[1]')).toEqual(DEFAULT_SETTINGS);
  });

  it('clamps a stored volume into range', () => {
    expect(parseSettings('{"volume":3,"muted":false}').volume).toBe(1);
    expect(parseSettings('{"volume":-1,"muted":false}').volume).toBe(0);
  });

  it('is silent when muted or at zero, and louder as the volume rises', () => {
    expect(outputGain({ volume: 1, muted: true })).toBe(0);
    expect(outputGain({ volume: 0, muted: false })).toBe(0);
    expect(outputGain({ volume: 0.5, muted: false })).toBeLessThan(
      outputGain({ volume: 1, muted: false }),
    );
  });

  it('unmutes when the slider moves above zero', () => {
    expect(withVolumeStep({ volume: 0.5, muted: true }, 7)).toEqual({ volume: 0.7, muted: false });
    expect(withVolumeStep({ volume: 0.5, muted: false }, 0)).toEqual({ volume: 0, muted: false });
    expect(VOLUME_STEPS).toBe(10);
  });

  it('counts zero volume as silent, like mute', () => {
    expect(isSilent({ volume: 0, muted: false })).toBe(true);
    expect(isSilent({ volume: 0.4, muted: true })).toBe(true);
    expect(isSilent({ volume: 0.4, muted: false })).toBe(false);
  });

  it('toggles mute, keeping the chosen volume', () => {
    expect(toggledMute({ volume: 0.8, muted: false })).toEqual({ volume: 0.8, muted: true });
    expect(toggledMute({ volume: 0.8, muted: true })).toEqual({ volume: 0.8, muted: false });
  });

  it('brings the sound back at the default volume when unmuting from zero', () => {
    expect(toggledMute({ volume: 0, muted: false })).toEqual(DEFAULT_SETTINGS);
    expect(toggledMute({ volume: 0, muted: true })).toEqual(DEFAULT_SETTINGS);
  });
});
