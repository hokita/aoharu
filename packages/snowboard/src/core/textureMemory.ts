export type TextureSize = {
  width: number;
  height: number;
  bytesPerTexel: number;
  mipmaps: boolean;
};

const MIP_CHAIN = 4 / 3;
const BYTES_PER_MEGABYTE = 1024 * 1024;

export function textureMegabytes(textures: readonly TextureSize[]): number {
  let bytes = 0;
  for (const { width, height, bytesPerTexel, mipmaps } of textures) {
    bytes += width * height * bytesPerTexel * (mipmaps ? MIP_CHAIN : 1);
  }
  return bytes / BYTES_PER_MEGABYTE;
}

type Size = { width: number; height: number };

export function cappedSize(size: Size, cap: number): Size | null {
  let { width, height } = size;
  if (Math.max(width, height) <= cap) return null;
  while (Math.max(width, height) > cap) {
    width = Math.max(1, Math.floor(width / 2));
    height = Math.max(1, Math.floor(height / 2));
  }
  return { width, height };
}

export function firstLevelWithin(levels: readonly Size[], cap: number): number {
  const index = levels.findIndex(({ width, height }) => Math.max(width, height) <= cap);
  return index === -1 ? Math.max(0, levels.length - 1) : index;
}
