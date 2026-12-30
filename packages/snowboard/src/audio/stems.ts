import { LAYERS, type Layer, type Stem, type Variant } from './arrangement.ts';
import { addPanned, addStereo, foldTail, type Stereo, stereo } from './dsp/buffer.ts';
import { crash, hat, kick, riser, snare } from './dsp/drums.ts';
import { addPingPong, addReverb } from './dsp/effects.ts';
import { type Noise, seededNoise } from './dsp/random.ts';
import { bassNote, leadNote, padNote, pluck } from './dsp/synths.ts';
import {
  arpNotes,
  bassLine,
  hatHits,
  kitHits,
  leadLine,
  type Note,
  padChords,
  RISER_FROM_STEP,
} from './patterns.ts';
import { BAR_SECONDS, PHRASE_SECONDS, SAMPLE_RATE, STEP_SECONDS } from './theory.ts';

const PHRASE_FRAMES = Math.round(PHRASE_SECONDS * SAMPLE_RATE);
const TAIL_FRAMES = Math.round(2.5 * SAMPLE_RATE);
const RENDER_FRAMES = PHRASE_FRAMES + TAIL_FRAMES;
const DOTTED_EIGHTH = Math.round(STEP_SECONDS * 3 * SAMPLE_RATE);

const HEADROOM = 0.8;
const LEVELS: Record<Layer, number> = {
  kit: 0.4,
  hats: 0.45,
  bass: 0.19,
  pad: 0.05,
  arp: 0.065,
  lead: 0.17,
  fx: 0.16,
};

const frameAt = (step: number) => Math.round(step * STEP_SECONDS * SAMPLE_RATE);
const mono = () => new Float32Array(RENDER_FRAMES);

function centred(source: Float32Array): Stereo {
  const out = stereo(RENDER_FRAMES);
  addPanned(out, source, 1, 0);
  return out;
}

function withEffects(dry: Stereo, effects: (out: Stereo, dry: Stereo) => void): Stereo {
  const out = stereo(RENDER_FRAMES);
  addStereo(out, dry, 1);
  effects(out, dry);
  return out;
}

function renderKit(variant: Variant, noise: Noise): Stereo {
  const hits = kitHits(variant);
  const body = mono();
  const snares = mono();
  for (const { step, velocity } of hits.kick) kick(body, frameAt(step), velocity, noise);
  for (const { step, velocity } of hits.snare) snare(snares, frameAt(step), velocity * 0.6, noise);
  for (const { step, velocity } of hits.crash) crash(body, frameAt(step), velocity * 0.35, noise);
  const snareSide = centred(snares);
  const out = centred(body);
  addStereo(out, snareSide, 1);
  addReverb(out, snareSide, { room: 0.35, damp: 0.5, wet: 0.5 });
  return out;
}

function renderHats(noise: Noise): Stereo {
  const { closed, open } = hatHits();
  const left = mono();
  const right = mono();
  closed.forEach(({ step, velocity }, index) => {
    hat(index % 2 === 0 ? left : right, frameAt(step), velocity, false, noise);
  });
  for (const { step, velocity } of open) hat(right, frameAt(step), velocity * 0.7, true, noise);
  const out = stereo(RENDER_FRAMES);
  addPanned(out, left, 1, -0.35);
  addPanned(out, right, 1, 0.35);
  return out;
}

function heldFrames(note: Note): number {
  return Math.round(note.steps * STEP_SECONDS * SAMPLE_RATE);
}

function renderBass(): Stereo {
  const out = mono();
  for (const note of bassLine()) bassNote(out, frameAt(note.step), heldFrames(note), note.note);
  return centred(out);
}

function renderPad(noise: Noise): Stereo {
  const dry = stereo(RENDER_FRAMES);
  for (const note of padChords())
    padNote(dry, frameAt(note.step), heldFrames(note), note.note, noise);
  return withEffects(dry, (out, source) =>
    addReverb(out, source, { room: 0.85, damp: 0.4, wet: 1.4 }),
  );
}

function renderArp(): Stereo {
  const dry = mono();
  for (const note of arpNotes()) pluck(dry, frameAt(note.step), note.note);
  return withEffects(centred(dry), (out, source) =>
    addPingPong(out, source, { samples: DOTTED_EIGHTH, feedback: 0.45, wet: 0.55 }),
  );
}

function renderLead(variant: Variant): Stereo {
  const dry = mono();
  for (const note of leadLine(variant))
    leadNote(dry, frameAt(note.step), heldFrames(note), note.note);
  const echoes = variant === 'echo' ? 0.7 : 0.35;
  return withEffects(centred(dry), (out, source) => {
    addPingPong(out, source, { samples: DOTTED_EIGHTH, feedback: echoes, wet: echoes });
    addReverb(out, source, { room: 0.7, damp: 0.5, wet: 0.8 });
  });
}

function renderFx(noise: Noise): Stereo {
  const dry = mono();
  riser(dry, frameAt(RISER_FROM_STEP), Math.round(BAR_SECONDS * SAMPLE_RATE), noise);
  return withEffects(centred(dry), (out, source) =>
    addReverb(out, source, { room: 0.8, damp: 0.3, wet: 1.2 }),
  );
}

function renderLayer({ layer, variant }: Stem, noise: Noise): Stereo {
  switch (layer) {
    case 'kit':
      return renderKit(variant, noise);
    case 'hats':
      return renderHats(noise);
    case 'bass':
      return renderBass();
    case 'pad':
      return renderPad(noise);
    case 'arp':
      return renderArp();
    case 'lead':
      return renderLead(variant);
    case 'fx':
      return renderFx(noise);
  }
}

export function renderStem(stem: Stem): Stereo {
  const rendered = renderLayer(stem, seededNoise(LAYERS.indexOf(stem.layer) + 1));
  const looped = foldTail(rendered, PHRASE_FRAMES);
  const level = LEVELS[stem.layer] * HEADROOM;
  for (let i = 0; i < PHRASE_FRAMES; i += 1) {
    looped.left[i] *= level;
    looped.right[i] *= level;
  }
  return looped;
}
