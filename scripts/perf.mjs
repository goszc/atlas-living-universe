import { chromium } from 'playwright-core';

const browser = await chromium.launch({
  headless: true,
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  args: ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--enable-gpu', '--enable-webgl', '--disable-frame-rate-limit', '--mute-audio'],
});
const context = await browser.newContext({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1 });
const page = await context.newPage();
const errors = [];
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text());
});

const measureFps = (ms = 3000) =>
  page.evaluate(
    (duration) =>
      new Promise((resolve) => {
        let frames = 0;
        const start = performance.now();
        const loop = () => {
          frames++;
          if (performance.now() - start < duration) requestAnimationFrame(loop);
          else resolve((frames / (performance.now() - start)) * 1000);
        };
        requestAnimationFrame(loop);
      }),
    ms,
  );

try {
  await page.goto('http://127.0.0.1:5173/?quality=auto', { waitUntil: 'load', timeout: 60000 });
  await page.waitForFunction(() => window.__atlas, null, { timeout: 90000 });
  await page.waitForTimeout(15000);
  const autoAtTitle = await page.evaluate(() => window.__atlas.state().quality);
  await page.locator('#enter').click();
  await page.waitForTimeout(4000);
  const autoFps = await measureFps();
  const autoLive = await page.evaluate(() => window.__atlas.state().quality);

  await page.evaluate(() => window.__atlas.quality('low'));
  await page.waitForTimeout(1500);
  const lowFps = await measureFps();
  const lowState = await page.evaluate(() => window.__atlas.state().quality);

  await page.evaluate(() => window.__atlas.quality('high'));
  await page.waitForTimeout(1500);
  const highFps = await measureFps();
  const highState = await page.evaluate(() => window.__atlas.state().quality);

  const gpu = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2');
    const ext = gl && gl.getExtension('WEBGL_debug_renderer_info');
    return gl ? (ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)) : 'none';
  });

  console.log(JSON.stringify({ gpu, autoAtTitle, autoLive, autoFps, lowState, lowFps, highState, highFps, errors: errors.slice(0, 5) }, null, 2));
} finally {
  await browser.close();
}
