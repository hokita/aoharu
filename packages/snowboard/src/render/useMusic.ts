import { type RefObject, useCallback, useEffect, useRef, useState } from 'react';

import { createMusic, type Music } from '../audio/engine.ts';
import type { MusicInput } from '../audio/reactions.ts';
import {
  type MusicSettings,
  outputGain,
  parseSettings,
  SETTINGS_KEY,
  serializeSettings,
  toggledMute,
  withVolumeStep,
} from '../audio/settings.ts';
import { startStemWorker } from '../audio/stemStore.ts';
import { cuesBetween, scrapeRate, type TrickView } from '../audio/trickCues.ts';
import type { Phase } from '../core/run.ts';

function loadSettings(): MusicSettings {
  try {
    return parseSettings(localStorage.getItem(SETTINGS_KEY));
  } catch {
    return parseSettings(null);
  }
}

function saveSettings(settings: MusicSettings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, serializeSettings(settings));
  } catch {
    return;
  }
}

type Options = { enabled: boolean; phase: Phase; paused: boolean; speed: RefObject<number> };

export type MusicControls = {
  settings: MusicSettings;
  toggleMute: () => void;
  setVolumeStep: (step: number) => void;
  hear: (view: TrickView) => void;
};

const GESTURES = ['pointerdown', 'pointerup', 'click', 'keydown'] as const;

export function useMusic({ enabled, phase, paused, speed }: Options): MusicControls {
  const [settings, setSettings] = useState(loadSettings);
  const latest = useRef(settings);
  const music = useRef<Music | null>(null);
  const wake = useRef<() => void>(() => {});
  const input = useRef<Omit<MusicInput, 'speed'>>({ phase, paused });
  input.current = { phase, paused };

  useEffect(() => {
    if (!enabled) return;
    if (navigator.audioSession) navigator.audioSession.type = 'ambient';
    const stems = startStemWorker();
    const readInput = (): MusicInput => ({ ...input.current, speed: speed.current });
    const onGesture = () => {
      if (latest.current.muted || document.hidden) return;
      music.current ??= createMusic(stems, readInput);
      music.current.setOutput(outputGain(latest.current));
      music.current.play();
    };
    const onVisibility = () => (document.hidden ? music.current?.hold() : onGesture());
    wake.current = onGesture;
    for (const gesture of GESTURES) window.addEventListener(gesture, onGesture, true);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      for (const gesture of GESTURES) window.removeEventListener(gesture, onGesture, true);
      document.removeEventListener('visibilitychange', onVisibility);
      wake.current = () => {};
      music.current?.dispose();
      music.current = null;
      stems.dispose();
    };
  }, [enabled, speed]);

  const apply = useCallback((next: MusicSettings) => {
    latest.current = next;
    setSettings(next);
    saveSettings(next);
    music.current?.setOutput(outputGain(next));
    if (next.muted) music.current?.hold();
    else wake.current();
  }, []);

  const toggleMute = useCallback(() => {
    apply(toggledMute(latest.current));
  }, [apply]);
  const setVolumeStep = useCallback(
    (step: number) => apply(withVolumeStep(latest.current, step)),
    [apply],
  );

  const heard = useRef<TrickView | null>(null);
  useEffect(() => {
    if (!paused) return;
    heard.current = null;
    music.current?.sfx.scrape(null);
  }, [paused]);
  const hear = useCallback((view: TrickView) => {
    const sfx = music.current?.sfx;
    const previous = heard.current;
    heard.current = view;
    if (!sfx || !previous) return;
    for (const cue of cuesBetween(previous, view)) sfx.play(cue);
    sfx.scrape(scrapeRate(view));
  }, []);

  return { settings, toggleMute, setVolumeStep, hear };
}
