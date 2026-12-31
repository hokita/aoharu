import { readFileSync } from 'node:fs';

import { gltfIO, PALETTE_FILE } from './assetFiles.ts';
import { baseColourImages } from './baseColour.ts';
import { riderAreaShares, VIEW_HEIGHT } from './paletteAreas.ts';
import { parsePalette } from './paletteCheck.ts';

const [input] = process.argv.slice(2);
if (!input) {
  console.error('usage: measureAreas.ts <rider.glb>');
  process.exit(1);
}
const document = await (await gltfIO()).read(input);
const palette = parsePalette(readFileSync(PALETTE_FILE, 'utf8'));
const shares = riderAreaShares(document, await baseColourImages(document), palette, VIEW_HEIGHT);
console.log(JSON.stringify(shares, null, 2));
