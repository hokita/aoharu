import { lazy, StrictMode, Suspense } from 'react';
import { createRoot } from 'react-dom/client';

import { debugView } from './debug/flags.ts';
import { ComingSoon } from './render/ComingSoon.tsx';
import './styles.css';

const ViewerPage = lazy(() =>
  import('./render/ViewerPage.tsx').then((module) => ({ default: module.ViewerPage })),
);

const container = document.getElementById('app');
if (!container) throw new Error('index.html has no #app element');

createRoot(container).render(
  <StrictMode>
    {debugView(window.location.search) === 'viewer' ? (
      <Suspense fallback={null}>
        <ViewerPage />
      </Suspense>
    ) : (
      <ComingSoon />
    )}
  </StrictMode>,
);
