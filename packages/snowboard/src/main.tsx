import { lazy, StrictMode, Suspense } from 'react';
import { createRoot } from 'react-dom/client';

import { debugView } from './debug/flags.ts';
import './styles.css';

const ViewerPage = lazy(() =>
  import('./render/ViewerPage.tsx').then((module) => ({ default: module.ViewerPage })),
);

const GamePage = lazy(() =>
  import('./render/GamePage.tsx').then((module) => ({ default: module.GamePage })),
);

const container = document.getElementById('app');
if (!container) throw new Error('index.html has no #app element');

createRoot(container).render(
  <StrictMode>
    <Suspense fallback={null}>
      {debugView(window.location.search) === 'viewer' ? <ViewerPage /> : <GamePage />}
    </Suspense>
  </StrictMode>,
);
