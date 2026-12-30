export type Stereo = { left: Float32Array; right: Float32Array };

export function stereo(frames: number): Stereo {
  return { left: new Float32Array(frames), right: new Float32Array(frames) };
}

export function addPanned(target: Stereo, mono: Float32Array, gain: number, pan: number): void {
  const angle = ((pan + 1) * Math.PI) / 4;
  const left = Math.cos(angle) * gain;
  const right = Math.sin(angle) * gain;
  for (let i = 0; i < mono.length; i += 1) {
    target.left[i] += mono[i] * left;
    target.right[i] += mono[i] * right;
  }
}

export function addStereo(target: Stereo, source: Stereo, gain: number): void {
  for (let i = 0; i < target.left.length; i += 1) {
    target.left[i] += source.left[i] * gain;
    target.right[i] += source.right[i] * gain;
  }
}

export function foldTail(source: Stereo, frames: number): Stereo {
  const folded = { left: source.left.slice(0, frames), right: source.right.slice(0, frames) };
  for (let i = frames; i < source.left.length; i += 1) {
    folded.left[(i - frames) % frames] += source.left[i];
    folded.right[(i - frames) % frames] += source.right[i];
  }
  return folded;
}
