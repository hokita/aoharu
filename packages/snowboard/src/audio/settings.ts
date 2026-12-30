export type MusicSettings = { volume: number; muted: boolean };

export const DEFAULT_SETTINGS: MusicSettings = { volume: 0.5, muted: false };
export const VOLUME_STEPS = 10;
export const SETTINGS_KEY = 'aoharu.snowboard.music';

const clamp01 = (value: number) => Math.min(1, Math.max(0, value));

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseJson(raw: string): unknown {
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export function parseSettings(raw: string | null): MusicSettings {
  const value = raw === null ? null : parseJson(raw);
  if (!isRecord(value)) return DEFAULT_SETTINGS;
  const { volume, muted } = value;
  if (typeof volume !== 'number' || !Number.isFinite(volume) || typeof muted !== 'boolean') {
    return DEFAULT_SETTINGS;
  }
  return { volume: clamp01(volume), muted };
}

export function serializeSettings(settings: MusicSettings): string {
  return JSON.stringify(settings);
}

export function outputGain({ volume, muted }: MusicSettings): number {
  return muted ? 0 : volume * volume;
}

export function withVolumeStep(settings: MusicSettings, step: number): MusicSettings {
  const volume = clamp01(Math.round(step) / VOLUME_STEPS);
  return { volume, muted: volume > 0 ? false : settings.muted };
}

export function isSilent({ volume, muted }: MusicSettings): boolean {
  return muted || volume === 0;
}

export function toggledMute(settings: MusicSettings): MusicSettings {
  if (!isSilent(settings)) return { ...settings, muted: true };
  return settings.volume === 0 ? DEFAULT_SETTINGS : { ...settings, muted: false };
}
