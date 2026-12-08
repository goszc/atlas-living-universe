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

const context = await browser.newContext({
  viewport: { width: 1600, height: 900 },
  deviceScaleFactor: 1,
});
const page = await context.newPage();
const errors = [];
page.on('console', (message) => {
  if (message.type() === 'error') errors.push(message.text());
});
page.on('pageerror', (error) => errors.push(String(error)));

async function shot(name) {
  await page.screenshot({ path: path.join(outDir, `${name}.png`) });
  console.log('shot', name);
}

try {
  await page.goto('http://127.0.0.1:5173/?quality=high', { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForTimeout(550);
  await page.screenshot({ path: path.join(outDir, 'loader.png') });
  console.log('shot loader');
  await page.waitForFunction(
    () => document.getElementById('enter') && !document.getElementById('enter').disabled,
    null,
    { timeout: 90000 },
  );
  await page.waitForTimeout(1800);

  const gpu = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2');
    if (!gl) return 'no webgl2';
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    return ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
  });

  await shot('title');
  await page.locator('#enter').click();
  await page.waitForTimeout(6500);
  await shot('origin');

  const views = [
    [1, 'star'],
    [2, 'nebula'],
    [3, 'pillars'],
    [4, 'worlds'],
    [5, 'aurelia-journey'],
    [6, 'abyss'],
    [7, 'epilogue'],
  ];

  for (const [section, name] of views) {
    await page.evaluate((index) => window.__atlas.warp(index), section);
    await page.waitForTimeout(1600);
    await shot(name);
  }

  await page.evaluate(() => window.__atlas.focus('aurelia'));
  await page.waitForTimeout(3400);
  await shot('aurelia-focus');
  await page.evaluate(() => window.__atlas.close());
  await page.waitForTimeout(900);

  await page.evaluate(() => window.__atlas.focus('thalassa'));
  await page.waitForTimeout(3400);
  await shot('thalassa-focus');
  await page.evaluate(() => window.__atlas.close());
  await page.waitForTimeout(900);

  await page.evaluate(() => window.__atlas.focus('nyx'));
  await page.waitForTimeout(3400);
  await shot('nyx-focus');
  await page.evaluate(() => window.__atlas.close());
  await page.waitForTimeout(900);

  await page.evaluate(() => window.__atlas.warp(6));
  await page.waitForTimeout(1200);
  await page.evaluate(() => window.__atlas.focus('vesper'));
  await page.waitForTimeout(4200);
  await shot('abyss-sequence');
  await page.waitForTimeout(5500);
  await shot('abyss-after');

  const state = await page.evaluate(() => window.__atlas.state());
  const metrics = await page.evaluate(() => window.__atlas.metrics?.() ?? null);
  console.log(JSON.stringify({ gpu, state, metrics, errors: errors.slice(0, 8) }, null, 2));
} finally {
  await browser.close();
}
