import { modelUrl } from '../core/modelUrl.ts';

const glbUrl = (path: string) => modelUrl(import.meta.env.BASE_URL, path, __MODEL_VERSIONS__);

export const PROPS_URL = glbUrl('models/props.glb');
export const BACKDROP_URL = glbUrl('models/backdrop.glb');
