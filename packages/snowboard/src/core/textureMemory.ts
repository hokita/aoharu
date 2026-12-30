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
