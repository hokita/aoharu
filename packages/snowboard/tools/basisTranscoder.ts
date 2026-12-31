import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { REVISION } from 'three';
import type { Plugin } from 'vite';

import { TRANSCODER_FILES, transcoderPath } from '../src/core/transcoder.ts';

const require = createRequire(import.meta.url);

type Asset = { fileName: string; source: Uint8Array };

export function transcoderAssets(): Asset[] {
  const folder = transcoderPath('', REVISION);
  return TRANSCODER_FILES.map((file) => ({
    fileName: `${folder}${file}`,
    source: new Uint8Array(readFileSync(require.resolve(`three/examples/jsm/libs/basis/${file}`))),
  }));
}

function contentType(fileName: string): string {
  return fileName.endsWith('.wasm') ? 'application/wasm' : 'text/javascript';
}

export function basisTranscoder(): Plugin {
  const assets = transcoderAssets();
  return {
    name: 'basis-transcoder',
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        const asset = assets.find((candidate) => request.url?.endsWith(`/${candidate.fileName}`));
        if (!asset) return next();
        response.setHeader('Content-Type', contentType(asset.fileName));
        response.end(asset.source);
      });
    },
    generateBundle() {
      for (const asset of assets) this.emitFile({ type: 'asset', ...asset });
    },
  };
}
