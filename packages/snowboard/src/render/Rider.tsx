import { useAnimations, useGLTF } from '@react-three/drei';
import { useEffect, useMemo } from 'react';

import { modelUrl } from '../core/modelUrl.ts';
import { addOutlines, toonify } from './toon.ts';

const RIDER_URL = modelUrl(import.meta.env.BASE_URL, 'models/rider.glb', __MODEL_VERSIONS__);
const OUTLINE_WIDTH = 0.004;

export function Rider({ outline }: { outline: boolean }) {
  const { scene, animations } = useGLTF(RIDER_URL);
  const model = useMemo(() => {
    toonify(scene);
    return scene;
  }, [scene]);
  const { actions } = useAnimations(animations, model);

  useEffect(() => {
    actions.stance_idle?.play();
  }, [actions]);

  useEffect(() => {
    if (!outline) return;
    const outlines = addOutlines(model, OUTLINE_WIDTH);
    return () => {
      for (const mesh of outlines) mesh.removeFromParent();
    };
  }, [model, outline]);

  return <primitive object={model} />;
}
