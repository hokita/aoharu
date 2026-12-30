import { useThree } from '@react-three/fiber';
import { useEffect } from 'react';
import { PerspectiveCamera } from 'three';

import { verticalFov } from '../core/view.ts';

export function CameraLens() {
  const camera = useThree((state) => state.camera);
  const aspect = useThree((state) => state.size.width / state.size.height);

  useEffect(() => {
    if (!(camera instanceof PerspectiveCamera)) return;
    camera.fov = verticalFov(aspect);
    camera.updateProjectionMatrix();
  }, [camera, aspect]);

  return null;
}
