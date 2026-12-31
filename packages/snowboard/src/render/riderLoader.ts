import { REVISION, type WebGLRenderer } from 'three';
import { type GLTFLoader, KTX2Loader } from 'three-stdlib';

import { transcoderPath } from '../core/transcoder.ts';

const ktx2Loaders = new WeakMap<WebGLRenderer, KTX2Loader>();

function ktx2For(renderer: WebGLRenderer): KTX2Loader {
  const found = ktx2Loaders.get(renderer);
  if (found) return found;
  const loader = new KTX2Loader()
    .setTranscoderPath(transcoderPath(import.meta.env.BASE_URL, REVISION))
    .detectSupport(renderer);
  ktx2Loaders.set(renderer, loader);
  return loader;
}

export function withKtx2(renderer: WebGLRenderer): (loader: GLTFLoader) => void {
  return (loader) => {
    loader.setKTX2Loader(ktx2For(renderer));
  };
}
