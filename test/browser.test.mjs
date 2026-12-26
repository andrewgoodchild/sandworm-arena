import { chromium } from 'playwright-core';
import test from 'node:test';
import assert from 'node:assert/strict';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { mkdtemp } from 'node:fs/promises';

test('local browser game', { timeout: 60000 }, async (t) => {
  const browser = await chromium.launch({
    channel: 'chrome',
    headless: true,
    args: ['--enable-unsafe-swiftshader'],
  });
  t.after(() => browser.close());
  const dir = await mkdtemp(join(tmpdir(), 'worm-'));
  console.log('Game screenshots saved to', dir);
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  const shot = (name) => page.screenshot({ path: join(dir, name + '.jpg'), quality: 90 });
  await page.goto(new URL('../index.html', import.meta.url).href);
  await page.waitForTimeout(1100);
  assert.deepEqual(errors, []);
  await shot('ready');
  assert.ok(await page.isVisible('#action #speed'));
  await page.click('[data-color="#53e2e9"]');
  assert.equal(await page.getAttribute('[aria-label="Cyan"]', 'aria-pressed'), 'true');
  // Read the rider's back in the same animation frame it was drawn, before
  // the browser discards WebGL's drawing buffer. Exclude the HUD and gloves.
  const sampleBack = () =>
    page.evaluate(
      () =>
        new Promise((resolve) => {
          invalidate();
          requestAnimationFrame(() => {
            const gl = document.querySelector('#world').getContext('webgl2');
            const pixels = new Uint8Array(48 * 48 * 4),
              rgb = [0, 0, 0];
            gl.readPixels(
              Math.floor(gl.drawingBufferWidth * 0.5) - 24,
              Math.floor(gl.drawingBufferHeight * 0.24) - 24,
              48,
              48,
              gl.RGBA,
              gl.UNSIGNED_BYTE,
              pixels,
            );
            for (let i = 0; i < pixels.length; i += 4)
              for (let j = 0; j < 3; j++) rgb[j] += pixels[i + j] / (48 * 48);
            resolve(rgb);
          });
        }),
    );
  const [r, g, b] = await sampleBack();
  assert.ok(g > r + 20 && b > r + 20 && g > 60, 'Expected cyan skin, sampled ' + [r, g, b]);
  await shot('cyan');
  await page.selectOption('#action #speed', '600');
  await page.selectOption('#action #dust', '0.45');
  await page.click('#help');
  assert.equal(await page.inputValue('dialog #speed'), '600');
  await page.click('#confirm');
  assert.equal(await page.inputValue('#action #speed'), '600');
  await page.keyboard.press('Space');
  await page.waitForFunction(() => board.turn === 1);
  await shot('riding');
  await page.keyboard.press('d');
  await page.waitForFunction(() => board.sandworms[0].dir === 1);
  await page.keyboard.press('Escape');
  assert.equal(await page.inputValue('dialog #speed'), '600');
  assert.equal(await page.inputValue('dialog #dust'), '0.45');
  await page.selectOption('dialog #dust', '0');
  await page.click('dialog [data-color="#ff6356"]');
  const red = await sampleBack();
  assert.ok(red[0] > red[2] + 20 && red[0] > 60, 'Expected red skin, sampled ' + red);
  await shot('pause');
  const turn = await page.evaluate(() => board.turn);
  await page.waitForTimeout(1200);
  assert.equal(await page.evaluate(() => board.turn), turn);
  await page.keyboard.press('Space');
  await page.waitForFunction(() => mode === 'over');
  assert.ok(await page.isVisible('#finalTurn canvas'));
  await shot('end');
  await page.click('#confirm');
  assert.equal(await page.evaluate(() => mode), 'playing');
  await page.evaluate(() => {
    board.sandworms[0].body = path([
      [5, 5],
      [5, 6],
      [5, 7],
    ]);
    board.sandworms[1].body = path([
      [4, 5],
      [4, 6],
      [4, 7],
    ]);
    board.sandworms[2].body = path([
      [6, 3],
      [6, 4],
      [6, 5],
      [6, 6],
    ]);
    board.sandworms[3].body = path([
      [1, 1],
      [1, 2],
      [1, 3],
    ]);
    board.sandworms.forEach((s) => (s.dir = 0));
    board.turn = 3;
    previous = board;
    elapsed = 0;
    hud();
  });
  await page.evaluate(() => new Promise(requestAnimationFrame));
  await shot('adjacent-lanes');
  await page.keyboard.down('q');
  await page.waitForFunction(() => look < -0.85);
  await shot('looking-left');
  await page.keyboard.up('q');
  await page.waitForFunction(() => Math.abs(look) < 0.02);
  assert.equal(await page.evaluate(() => board.sandworms[0].dir), 0);
  await page.mouse.move(660, 400);
  await page.mouse.move(990, 400);
  await page.waitForFunction(() => look > 0.35);
  await page.waitForFunction(() => Math.abs(look) < 0.02);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload();
  await page.waitForTimeout(900);
  assert.ok(await page.isVisible('#action #speed'));
  assert.ok(await page.isVisible('#action #dust'));
  await shot('mobile');
  assert.deepEqual(errors, []);
});
