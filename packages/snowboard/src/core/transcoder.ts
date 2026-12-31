export const TRANSCODER_FILES = ['basis_transcoder.js', 'basis_transcoder.wasm'] as const;

export function transcoderPath(base: string, revision: string): string {
  return `${base}basis/${revision}/`;
}
