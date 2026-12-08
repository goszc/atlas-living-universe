import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';

const CHROME = process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const outDir = path.resolve('qa');
fs.mkdirSync(outDir, { recursive: true });

const browser = await chromium.launch({
  headless: true,
  executablePath: CHROME,
  args: [
    '--use-angle=d3d11',
    '--ignore-gpu-blocklist',
    '--enable-gpu',
    '--enable-webgl',
    '--disable-frame-rate-limit',
    '--hide-scrollbars',
    '--mute-audio',
  ],
});
const context = await browser.newContext({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1 });
const page = await context.newPage();
const errors = [];
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text());
});
page.on('pageerror', (error) => errors.push(String(error)));

const shot = async (name) => {
  await page.screenshot({ path: path.join(outDir, `${name}.png`) });
  console.log('shot', name);
};

try {
  await page.goto('http://127.0.0.1:5173/?quality=high', { waitUntil: 'load', timeout: 60000 });
  await page.waitForFunction(() => window.__atlas, null, { timeout: 90000 });
  await page.waitForTimeout(1800);
  await shot('quick-title');
  await page.locator('#enter').click();
  await page.waitForTimeout(5500);
  await shot('quick-origin');

  for (const id of ['aurelia', 'thalassa', 'nyx']) {
    await page.evaluate((bodyId) => window.__atlas.focus(bodyId), id);
    await page.waitForTimeout(3800);
    await shot(`quick-${id}`);
    await page.evaluate(() => window.__atlas.close());
    await page.waitForTimeout(1000);
  }

  await page.evaluate(() => window.__atlas.warp(5));
  await page.waitForTimeout(1600);
  await shot('quick-abyss');
  await page.evaluate(() => window.__atlas.focus('vesper'));
  await page.waitForTimeout(6500);
  await shot('quick-bh-seq');

  const fps = await page.evaluate(
    () =>
      new Promise((resolve) => {
        let frames = 0;
        const start = performance.now();
        const loop = () => {
          frames++;
          if (performance.now() - start < 3000) requestAnimationFrame(loop);
          else resolve((frames / (performance.now() - start)) * 1000);
        };
        requestAnimationFrame(loop);
      }),
  );
  const state = await page.evaluate(() => window.__atlas.state());
  const metrics = await page.evaluate(() => window.__atlas.metrics());
  console.log(JSON.stringify({ fps, state, metrics, errors: errors.slice(0, 6) }, null, 2));
} finally {
  await browser.close();
}
