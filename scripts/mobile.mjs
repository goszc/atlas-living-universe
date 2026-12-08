import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';

const CHROME = process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const outDir = path.resolve('qa');
fs.mkdirSync(outDir, { recursive: true });

const browser = await chromium.launch({
  headless: true,
  executablePath: CHROME,
  args: ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--enable-gpu', '--enable-webgl', '--disable-frame-rate-limit', '--mute-audio'],
});
const context = await browser.newContext({
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
  userAgent:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1',
});
const page = await context.newPage();
const errors = [];
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text());
});
page.on('pageerror', (e) => errors.push(String(e)));

try {
  await page.goto('http://127.0.0.1:5173/?quality=high', { waitUntil: 'load', timeout: 60000 });
  await page.waitForFunction(() => window.__atlas, null, { timeout: 90000 });
  await page.waitForTimeout(1800);
  await page.screenshot({ path: path.join(outDir, 'mobile-title.png') });
  const info = await page.evaluate(() => ({
    coarse: matchMedia('(pointer: coarse)').matches,
    touch: navigator.maxTouchPoints,
    overflow: document.documentElement.scrollWidth > window.innerWidth,
    width: window.innerWidth,
  }));
  await page.locator('#enter').click();
  await page.waitForTimeout(2000);
  await page.evaluate(() => window.__atlas.warp(0));
  await page.waitForTimeout(1500);
  await page.screenshot({ path: path.join(outDir, 'mobile-origin.png') });

  const before = await page.evaluate(() => window.__atlas.state().section);
  await page.mouse.move(195, 690);
  await page.mouse.down();
  await page.mouse.move(195, 480, { steps: 12 });
  await page.mouse.up();
  await page.waitForTimeout(1200);
  const afterSwipe = await page.evaluate(() => window.__atlas.state());
  await page.screenshot({ path: path.join(outDir, 'mobile-swiped.png') });

  const star = await page.evaluate(() => window.__atlas.screenPosition('star'));
  if (star && star.visible) {
    await page.touchscreen.tap(Math.round(star.x), Math.round(star.y));
    await page.waitForTimeout(2500);
    await page.screenshot({ path: path.join(outDir, 'mobile-dossier.png') });
  }

  console.log(JSON.stringify({ info, before, afterSwipe, star, errors: errors.slice(0, 6) }, null, 2));
} finally {
  await browser.close();
}
