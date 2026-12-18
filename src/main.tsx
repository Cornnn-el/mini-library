import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/alegreya/500.css';
import '@fontsource/alegreya/700.css';
import '@fontsource/alegreya-sans/400.css';
import '@fontsource/alegreya-sans/500.css';
import '@fontsource/alegreya-sans/700.css';
import './styles.css';
import App from './App';

// Ask the browser not to evict IndexedDB under storage pressure.
navigator.storage?.persist?.().catch(() => { });

// Dev server only: ?seed=progress-demo adds the "Demo" island (see README). Production builds drop this branch.
const seeded = import.meta.env.DEV && location.search.includes('seed=progress-demo')
  ? import('./tracker/progress/demoSeed').then((m) => m.seedProgressDemo()).catch((e) => console.error('[seed] failed', e))
  : Promise.resolve();

void seeded.then(() => createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
));
