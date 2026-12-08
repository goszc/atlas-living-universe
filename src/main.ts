import { AtlasExperience } from './AtlasExperience';

const canvas = document.getElementById('stage') as HTMLCanvasElement | null;
const fallback = document.getElementById('fallback');

if (!canvas) {
  throw new Error('ATLAS: canvas not found.');
}

const experience = new AtlasExperience(canvas);

experience.init().catch((error: unknown) => {
  console.error('[ATLAS] initialisation failed', error);
  const loader = document.getElementById('loader');
  if (loader) (loader as HTMLElement).style.display = 'none';
  if (fallback) {
    fallback.hidden = false;
    const detail = fallback.querySelector('span');
    if (detail) {
      detail.textContent =
        'The universe could not be initialised on this device. Enable WebGL 2 and hardware acceleration, then reload.';
    }
  }
  document.body.classList.remove('is-loading');
});

window.addEventListener('beforeunload', () => {
  experience.dispose();
});
