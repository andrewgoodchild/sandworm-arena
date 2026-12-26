import { chromium } from 'playwright-core';
import test from 'node:test';
import assert from 'node:assert/strict';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { mkdtemp } from 'node:fs/promises';

test('every game mode previews and plays in the browser', { timeout: 60000 }, async (t) => {
  const browser = await chromium.launch({
    channel: 'chrome',
    headless: true,
    args: ['--enable-unsafe-swiftshader'],
  });
  t.after(() => browser.close());
  const dir = await mkdtemp(join(tmpdir(), 'worm-modes-'));
  console.log('Mode screenshots saved to', dir);
  await Promise.all(
    [
      ['royale', 4],
      ['duels', 2],
      ['constrictor', 4],
    ].map(async ([name, riders]) => {
      const page = await browser.newPage({ viewport: { width: 1200, height: 750 } }),
        errors = [];
      page.on('pageerror', (e) => errors.push(e.message));
      page.on('console', (m) => {
        if (m.type() === 'error') errors.push(m.text());
      });
      await page.goto(new URL('../index.html', import.meta.url).href);
      await page.selectOption('#action #ruleset', name);
      await page.waitForTimeout(500);
      await page.screenshot({ path: join(dir, name + '-ready.jpg'), quality: 88 });
      assert.equal(await page.locator('.rider:visible').count(), riders);
      await page.keyboard.press('Space');
      await page.waitForFunction(() => board.turn >= 2);
      assert.equal(await page.evaluate(() => board.mode), name);
      assert.equal(await page.isVisible('#health'), name !== 'constrictor');
      await page.keyboard.press('Escape');
      assert.match(await page.textContent('#detail'), new RegExp(name, 'i'));
      await page.screenshot({ path: join(dir, name + '-pause.jpg'), quality: 88 });
      assert.deepEqual(errors, []);
    }),
  );
  // Chrome lets a second Escape close a dialog without a cancel event.
  const page = await browser.newPage();
  await page.goto(new URL('../index.html', import.meta.url).href);
  await page.keyboard.press('Space');
  await page.waitForFunction(() => mode === 'playing');
  await page.evaluate(() => board.sandworms.slice(1).forEach((s) => (s.death = 'Out')));
  await page.waitForFunction(() => mode === 'over');
  for (let i = 0; i < 4; i++) {
    await page.keyboard.press('Escape');
    await page.waitForTimeout(60);
  }
  assert.ok(await page.isVisible('#confirm'));
  await page.click('#confirm');
  assert.equal(await page.evaluate(() => mode), 'playing');
});
