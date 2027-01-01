// Offline use, updates, installing, and saving from a Home Screen app.
import { expect, test } from '@playwright/test';
import { createSite } from '../../tools/serve.mjs';
import { choose, makePicture, openApp, ready, setSlider } from './helpers.js';

const startSite = async (change) => {
  const server = createSite(change);
  await new Promise((resolve) => server.listen(0, resolve));
  const stop = () => new Promise((resolve) => { server.close(resolve); server.closeAllConnections(); });
  return { url: `http://localhost:${server.address().port}/Gridcraft/`, stop };
};

test('after one visit everything works with the server gone', async ({ page }) => {
  const site = await startSite();
  const problems = await openApp(page, site.url);
  await page.evaluate(() => navigator.serviceWorker.ready);
  await site.stop();
  await page.context().setOffline(true);

  await page.reload();
  await ready(page);
  expect(await page.evaluate(() => document.fonts.load('16px Overpass').then((f) => f.length))).toBeGreaterThan(0);
  await choose(page, await makePicture(page, 900, 450));
  await expect(page.locator('#fact-grid')).toHaveText('98 x 49');
  await setSlider(page, 'colors', 8);
  await page.selectOption('#style', 'vangogh');
  await page.click('#build');
  await expect(page.locator('#pages canvas').first()).toBeVisible();
  const [download] = await Promise.all([page.waitForEvent('download'), page.click('#save')]);
  expect(download.suggestedFilename()).toMatch(/^cross-stitch-98x49-\d+-colors\.pdf$/);
  await page.reload();
  await expect(page.locator('#fact-grid')).toHaveText('98 x 49');
  await page.click('#use-sample');
  await expect(page.locator('#fact-grid')).toHaveText('70 x 93');
  expect(problems).toEqual([]);
});

test('an update waits for the button, then replaces the old files and keeps settings', async ({ page }) => {
  let next = false;
  const site = await startSite((path, body) => {
    if (!next) return body;
    if (path === 'sw.js') return String(body).replace(/VERSION = '\w+'/, "VERSION = 'next'");
    if (path === 'index.html') return String(body).replace('<h2>About</h2>', '<h2>About the next version</h2>');
    return body;
  });
  await openApp(page, site.url);
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    await caches.open('another-project-v1');
  });
  await expect(page.locator('#update')).toBeHidden();
  await setSlider(page, 'colors', 11);
  next = true;
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await expect(page.locator('#update')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'About the next version' })).toHaveCount(0);

  await page.click('#update-now');
  await expect(page.getByRole('heading', { name: 'About the next version' })).toBeVisible();
  await expect(page.locator('#colors')).toHaveValue('11');
  await expect.poll(() => page.evaluate(() => caches.keys().then((k) => k.sort()))).toEqual(['another-project-v1', 'gridcraft-app-next']);
  await expect(page.locator('#update')).toBeHidden();
  await site.stop();
});

test('install button appears only when the browser offers it', async ({ page }) => {
  await openApp(page);
  await expect(page.locator('#install')).toBeHidden();
  await expect(page.locator('#install-hint')).toBeHidden();
  await page.evaluate(() => {
    const e = new Event('beforeinstallprompt', { cancelable: true });
    e.prompt = () => { window.prompted = true; };
    dispatchEvent(e);
  });
  await page.click('#install');
  expect(await page.evaluate(() => window.prompted)).toBe(true);
  await expect(page.locator('#install')).toBeHidden();
});

test.describe('iPhone', () => {
  test.use({ userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1' });

  test('shows the Home Screen hint in the browser', async ({ page }) => {
    await openApp(page);
    await expect(page.locator('#install-hint')).toBeVisible();
  });

  test('an installed app shares the PDF, accepts a cancel, and falls back to a download', async ({ page }) => {
    await page.addInitScript(() => {
      window.shared = [];
      Object.defineProperty(navigator, 'standalone', { value: true });
      navigator.canShare = () => true;
      navigator.share = async ({ files }) => {
        shared.push(files[0].name);
        if (window.shareFails) throw new DOMException('no', window.shareFails);
      };
    });
    await openApp(page);
    await expect(page.locator('#install-hint')).toBeHidden();
    await page.click('#build');
    await page.click('#save');
    await expect(page.locator('#save-note')).toContainText('Saved.');
    expect(await page.evaluate(() => shared)).toEqual(['cross-stitch-70x93-20-colors.pdf']);

    await page.evaluate(() => { window.shareFails = 'AbortError'; });
    await page.click('#save');
    await expect(page.locator('#save-note')).toHaveText('');
    await expect(page.locator('#save')).toBeEnabled();

    // too slow for the browser's liking: the finished file waits for another press
    await page.evaluate(() => { window.shareFails = 'NotAllowedError'; });
    await page.click('#save');
    await expect(page.locator('#save-note')).toContainText('once more to share');
    await Promise.all([page.waitForEvent('download'), page.click('#save')]);
  });
});

test('a failed save says so and can be tried again', async ({ page }) => {
  await openApp(page);
  await page.click('#build');
  await expect(page.locator('#pattern')).toBeVisible();
  await page.evaluate(() => {
    const real = HTMLCanvasElement.prototype.toDataURL;
    HTMLCanvasElement.prototype.toDataURL = function () {
      HTMLCanvasElement.prototype.toDataURL = real;
      throw new Error('out of memory');
    };
  });
  await page.click('#save');
  await expect(page.locator('#save-note')).toContainText('not saved');
  await Promise.all([page.waitForEvent('download'), page.click('#save')]);
});
