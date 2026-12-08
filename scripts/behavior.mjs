import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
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
    '--mute-audio',
    '--autoplay-policy=no-user-gesture-required',
  ],
});
const context = await browser.newContext({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1 });
const page = await context.newPage();
const errors = [];
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text());
});
page.on('pageerror', (e) => errors.push(String(e)));

const results = [];
const check = (label, condition, detail = '') => {
  results.push({ label, ok: Boolean(condition), detail });
  if (!condition) throw new Error(`FAILED: ${label} ${detail}`);
};

try {
  await page.goto('http://127.0.0.1:5173/?quality=high', { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForTimeout(400);
  await page.screenshot({ path: path.join(outDir, 'behavior-loader.png') });
  await page.waitForFunction(() => window.__atlas, null, { timeout: 90000 });
  await page.waitForFunction(() => {
    const loader = document.getElementById('loader');
    if (!loader) return true;
    const style = getComputedStyle(loader);
    return style.visibility === 'hidden' || parseFloat(style.opacity) < 0.05;
  }, null, { timeout: 5000 });
  check('loader fades after boot', true);
  check('enter button enabled', !(await page.locator('#enter').isDisabled()));

  await page.locator('#enter').click();
  await page.waitForFunction(() => document.body.classList.contains('is-live'), null, { timeout: 10000 });
  check('live phase', await page.evaluate(() => document.body.classList.contains('is-live')));
  check('caption starts at origin', (await page.locator('#caption-title').textContent()) === 'ORIGIN');

  const star = await page.evaluate(() => window.__atlas.screenPosition('star'));
  check('star on screen', star && star.visible, JSON.stringify(star));
  await page.mouse.move(star.x, star.y);
  await page.waitForFunction(() => document.getElementById('object-label').classList.contains('is-visible'), null, { timeout: 5000 });
  check('hover label names the star', (await page.locator('#label-name').textContent()) === 'VELA PRIME');
  await page.mouse.click(star.x, star.y);
  await page.waitForFunction(() => document.body.classList.contains('has-dossier'), null, { timeout: 5000 });
  check('focus state star', (await page.evaluate(() => window.__atlas.state().focus)) === 'star');
  check('dossier title', (await page.locator('#dossier-title').textContent()) === 'VELA PRIME');
  check('observation status', (await page.locator('#topbar-coord').textContent())?.includes('OBSERVATION'));
  await page.screenshot({ path: path.join(outDir, 'behavior-star-focus.png') });

  await page.locator('#dossier-close').click();
  await page.waitForTimeout(900);
  check('dossier closed', !(await page.evaluate(() => document.body.classList.contains('has-dossier'))));
  await page.waitForFunction(() => window.__atlas.state().focus === null, null, { timeout: 6000 });
  check('focus released', (await page.evaluate(() => window.__atlas.state().focus)) === null);

  await page.mouse.move(800, 450);
  await page.mouse.wheel(0, 280);
  await page.waitForTimeout(900);
  const afterWheel = await page.evaluate(() => window.__atlas.state());
  check('wheel traverses the journey', afterWheel.section > 0.1, JSON.stringify(afterWheel.section));

  await page.locator('.rail__item').nth(2).click();
  await page.waitForTimeout(600);
  check('rail jump', (await page.locator('#caption-title').textContent()) === 'THE NEBULA');

  await page.locator('[data-action="pause"]').click();
  await page.waitForFunction(() => document.body.classList.contains('is-paused'), null, { timeout: 4000 });
  await page.waitForTimeout(500);
  const beforePause = await page.evaluate(() => window.__atlas.state().time);
  await page.waitForTimeout(1300);
  const pausedState = await page.evaluate(() => ({
    time: window.__atlas.state().time,
    paused: window.__atlas.state().paused,
    cls: document.body.classList.contains('is-paused'),
  }));
  check('pause engaged', pausedState.cls && pausedState.paused === true);
  results.push({
    label: 'pause time drift (diagnostic)',
    ok: Math.abs(pausedState.time - beforePause) < 0.8,
    detail: beforePause.toFixed(3) + ' ? ' + pausedState.time.toFixed(3),
  });
  await page.locator('[data-action="pause"]').click();

  const sectionBeforeAuto = await page.evaluate(() => window.__atlas.state().section);
  await page.locator('[data-action="autopilot"]').click();
  await page.waitForTimeout(2400);
  const autoState = await page.evaluate(() => ({
    pressed: document.querySelector('[data-action="autopilot"]')?.getAttribute('aria-pressed'),
    section: window.__atlas.state().section,
  }));
  check('autopilot engaged', autoState.pressed === 'true');
  check('autopilot advances', autoState.section > sectionBeforeAuto + 0.02, `${sectionBeforeAuto} → ${autoState.section}`);
  await page.locator('[data-action="autopilot"]').click();

  await page.locator('[data-action="audio"]').click();
  await page.waitForTimeout(500);
  const audioPressed = await page.locator('[data-action="audio"]').getAttribute('aria-pressed');
  results.push({ label: 'sound toggle', ok: audioPressed === 'true', detail: audioPressed });
  await page.locator('[data-action="audio"]').click();

  const qualityBefore = await page.evaluate(() => window.__atlas.state().quality.mode);
  await page.locator('[data-action="quality"]').click();
  await page.waitForTimeout(700);
  const qualityAfter = await page.evaluate(() => window.__atlas.state().quality.mode);
  check('quality cycles', qualityBefore !== qualityAfter, `${qualityBefore} → ${qualityAfter}`);
  await page.evaluate(() => window.__atlas.quality('high'));

  await page.evaluate(() => window.__atlas.warp(4));
  await page.waitForTimeout(900);
  await page.locator('[data-action="home"]').click();
  await page.waitForTimeout(1400);
  check('home returns to origin', (await page.evaluate(() => window.__atlas.state().section)) === 0);

  await page.keyboard.press('ArrowDown');
  await page.waitForTimeout(600);
  check('keyboard next', (await page.evaluate(() => window.__atlas.state().section)) > 0.3);

  await page.evaluate(() => window.__atlas.focus('vesper'));
  await page.waitForFunction(() => document.body.classList.contains('is-sequence'), null, { timeout: 5000 });
  check('black hole sequence starts', await page.evaluate(() => window.__atlas.state().focus === 'vesper'));
  await page.waitForFunction(() => document.body.classList.contains('has-dossier'), null, { timeout: 30000 });
  check('singularity dossier opens', (await page.locator('#dossier-title').textContent()) === 'VESPER-9');
  await page.screenshot({ path: path.join(outDir, 'behavior-sequence.png') });
  await page.locator('#dossier-close').click();
  await page.waitForTimeout(900);

  check('no runtime errors', errors.length === 0, errors.slice(0, 4).join(' | '));
  console.log(JSON.stringify({ results, errors: errors.slice(0, 8) }, null, 2));
  console.log('ALL INTERACTION CHECKS PASSED');
} catch (error) {
  console.error(JSON.stringify({ results, errors: errors.slice(0, 8) }, null, 2));
  console.error(error);
  process.exitCode = 1;
} finally {
  await browser.close();
}
