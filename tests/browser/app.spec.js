import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import jsQR from 'jsqr';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { choose, LOCATION, makePicture, openApp, ready, setPrice, setSlider, withExif } from './helpers.js';

const grid = (page) => page.locator('#fact-grid');
const savePdf = async (page) => {
  const [download] = await Promise.all([page.waitForEvent('download'), page.click('#save')]);
  return { name: download.suggestedFilename(), bytes: await readFile(await download.path()) };
};

test('opens with the sample, which uses at least 20 colors', async ({ page }) => {
  const problems = await openApp(page);
  await expect(grid(page)).toHaveText('70 x 93');
  await expect(page.locator('#use-sample')).toBeHidden();
  await setSlider(page, 'colors', 40);
  await expect.poll(async () => +(await page.locator('#fact-colors').textContent())).toBeGreaterThan(20);
  expect(problems).toEqual([]);
});

test('opens landscape, rotated and transparent pictures, and explains broken ones', async ({ page }) => {
  const problems = await openApp(page);
  await setSlider(page, 'zoom', 2);
  await setSlider(page, 'panX', 10);
  await setSlider(page, 'colors', 12);
  const landscape = await makePicture(page, 1200, 800);
  await choose(page, landscape);
  await expect(grid(page)).toHaveText('98 x 65');
  await expect(page.locator('#zoom')).toHaveValue('1');
  await expect(page.locator('#panX')).toHaveValue('50');
  await expect(page.locator('#colors')).toHaveValue('12');

  // a file the browser can't read changes nothing but the message
  await setSlider(page, 'zoom', 1.5);
  await choose(page, Buffer.from('not a picture'), 'photo.heic', 'image/heic');
  await expect(page.locator('#photo-note')).toContainText("can't open that file");
  await expect(page.locator('#zoom')).toHaveValue('1.5');
  await expect(grid(page)).toHaveText('98 x 65');

  await choose(page, withExif(landscape));
  await expect(grid(page)).toHaveText('65 x 98');

  // see-through becomes white
  await choose(page, await makePicture(page, 300, 300, 'image/png'), 'clear.png', 'image/png');
  await expect(grid(page)).toHaveText('70 x 70');
  await expect(page.locator('#fact-colors')).toHaveText('1');
  await expect(page.locator('#threads i')).toHaveCSS('background-color', 'rgb(252, 251, 248)');

  await page.click('#use-sample');
  await expect(grid(page)).toHaveText('70 x 93');
  expect(problems).toEqual([]);
});

test('every control updates the preview and its own label', async ({ page }) => {
  const problems = await openApp(page);
  const look = () => page.locator('#preview').evaluate((c) => c.toDataURL());
  const changes = async (action) => {
    const before = await look();
    await action();
    await expect.poll(look).not.toBe(before);
  };
  await page.click('summary');
  await changes(() => setSlider(page, 'zoom', 2));
  await changes(() => setSlider(page, 'panX', 0));
  await changes(() => setSlider(page, 'panY', 100));
  await changes(() => page.selectOption('#size', '4x6'));
  await changes(() => setSlider(page, 'count', 7));
  await changes(() => setSlider(page, 'colors', 6));
  await changes(() => setSlider(page, 'smoothing', 3));
  await changes(() => page.getByRole('radio', { name: 'Square' }).check());
  await changes(() => page.getByRole('radio', { name: 'Tall' }).check());
  await changes(() => setSlider(page, 'hue', 270));
  await changes(() => setSlider(page, 'tint', 100));
  for (const [id, words] of Object.entries({
    zoom: '2.00x', panX: 'Far left', panY: 'Bottom', count: '22 count', colors: 'Up to 6', hue: 'Blue', tint: '100%', smoothing: 'Strong',
  })) {
    await expect(page.locator(`#${id}-value`)).toHaveText(words);
    await expect(page.locator(`#${id}`)).toHaveAttribute('aria-valuetext', words);
  }
  // the last of many quick changes wins
  await page.locator('#colors').evaluate((el) => {
    for (let v = 40; v >= 5; v--) {
      el.value = v;
      el.dispatchEvent(new Event('input', { bubbles: true }));
    }
  });
  await expect(page.locator('#fact-colors')).toHaveText('5');
  await expect(page.locator('#fact-size')).toHaveText('3 x 6 in');
  expect(problems).toEqual([]);
});

test('estimate and built pages follow the price; other changes mark the pages out of date', async ({ page }) => {
  const problems = await openApp(page);
  await expect(page.locator('#estimate-main')).toHaveText('$18.00');
  await expect(page.locator('#estimate-detail')).toContainText('20 skeins at $0.90 each');
  await setPrice(page, '');
  await expect(page.locator('#estimate-main')).toHaveText('20 skeins');
  await expect(page.locator('#estimate-detail')).toContainText('Add a price');
  await page.reload();
  await ready(page);
  await expect(page.locator('#estimate-main')).toHaveText('20 skeins');
  await page.click('#build');
  await expect(page.locator('#pages .page')).toHaveCount(7);
  const cover = async () => {
    const first = page.locator('#pages .page').first();
    await first.scrollIntoViewIfNeeded(); // pages far from the screen are not kept
    return first.locator('canvas').evaluate((c) => c.toDataURL());
  };
  const before = await cover();
  await setPrice(page, '$0,99');
  await expect(page.locator('#estimate-main')).toHaveText('$19.80');
  await expect(page.locator('#summary')).toContainText('$19.80');
  expect(await cover()).not.toBe(before);
  await expect(page.locator('#stale')).toBeHidden();

  await setSlider(page, 'colors', 10);
  await expect(page.locator('#stale')).toBeVisible();
  await expect(page.locator('#summary')).toContainText('20 colors');
  await setSlider(page, 'colors', 20);
  await expect(page.locator('#stale')).toBeHidden();

  // building straight after a change uses the change
  await setSlider(page, 'colors', 9);
  await page.click('#build');
  await expect(page.locator('#summary')).toContainText('9 colors');
  await expect(page.locator('#stale')).toBeHidden();
  expect(problems).toEqual([]);
});

test('saves a readable PDF with no photo location in it or in storage', async ({ page }) => {
  const problems = await openApp(page);
  await choose(page, withExif(await makePicture(page, 1200, 900)));
  await expect(grid(page)).toHaveText('70 x 93');
  await setPrice(page, '0.99');
  await page.click('#build');
  await expect(page.locator('#pages .page')).toHaveCount(7);
  await page.selectOption('#chart-style', 'bw');
  const { name, bytes } = await savePdf(page);
  const colors = await page.locator('#fact-colors').textContent();
  expect(name).toBe(`cross-stitch-70x93-${colors}-colors.pdf`);
  await expect(page.locator('#save-note')).toContainText('Saved. Print at 100% or Fit to page on Letter paper.');

  const pdf = await getDocument({ data: new Uint8Array(bytes), verbosity: 0 }).promise;
  expect(pdf.numPages).toBe(7);
  const { items } = await (await pdf.getPage(4)).getTextContent();
  expect(items.map((i) => i.str).join(' ')).toContain('Gray squares are NOT part of this section');
  expect(bytes.includes(LOCATION) || bytes.includes('Exif')).toBe(false);

  const saved = await page.evaluate(
    () =>
      new Promise((resolve) => {
        const open = indexedDB.open('gridcraft-pictures');
        open.onsuccess = () => {
          const get = open.result.transaction('pictures').objectStore('pictures').get('current');
          get.onsuccess = () => resolve([Object.keys(get.result).sort(), get.result.width, get.result.height, get.result.data.length]);
        };
      }),
  );
  expect(saved).toEqual([['data', 'height', 'width'], 675, 900, 675 * 900 * 4]);
  expect(problems).toEqual([]);
});

test('remembers settings, price and photo; the sample button forgets the photo', async ({ page }) => {
  await openApp(page);
  await choose(page, await makePicture(page, 800, 800));
  await expect(grid(page)).toHaveText('70 x 70');
  await setSlider(page, 'count', 1);
  await setSlider(page, 'hue', 180);
  await page.selectOption('#size', '8x10');
  await page.getByRole('radio', { name: 'Tall' }).check();
  await setPrice(page, '1.50');
  await expect(grid(page)).toHaveText('40 x 80');
  const look = () => page.locator('#preview').evaluate((c) => c.toDataURL());
  const before = await look();
  await page.reload();
  await expect(grid(page)).toHaveText('40 x 80');
  expect(await look()).toBe(before);
  await expect(page.locator('#price')).toHaveValue('1.50');
  await expect(page.locator('#hue')).toHaveValue('180');
  expect(await page.evaluate(() => Object.keys(localStorage).every((k) => k.startsWith('gridcraft-')))).toBe(true);

  await page.click('#use-sample');
  await expect(page.locator('#use-sample')).toBeHidden();
  await page.reload();
  await ready(page);
  await expect(page.locator('#use-sample')).toBeHidden();
  await expect(page.locator('#hue')).toHaveValue('180');
});

test('works when storage is blocked or holds nonsense', async ({ browser, baseURL }) => {
  const page = await browser.newPage({ baseURL });
  await page.addInitScript(() => {
    for (const name of ['localStorage', 'indexedDB']) {
      Object.defineProperty(window, name, { get: () => { throw new DOMException('blocked', 'SecurityError'); } });
    }
  });
  expect(await openApp(page)).toEqual([]);
  await choose(page, await makePicture(page, 600, 600));
  await expect(grid(page)).toHaveText('70 x 70');
  await page.close();

  const other = await browser.newPage({ baseURL });
  await other.addInitScript(() => {
    localStorage.setItem('gridcraft-settings', '{"size":"big","count":13,"colors":900,"shape":"blob","hue":"red","tint":1e9}');
  });
  expect(await openApp(other)).toEqual([]);
  await expect(grid(other)).toHaveText('70 x 93');
  await expect(other.locator('#colors')).toHaveValue('40');
  await other.close();
});

test('converts on the page when workers are not available', async ({ page }) => {
  await page.addInitScript(() => { window.Worker = class { constructor() { throw new Error('none'); } }; });
  expect(await openApp(page)).toEqual([]);
  await expect(grid(page)).toHaveText('70 x 93');
  await setSlider(page, 'count', 0);
  await expect(grid(page)).toHaveText('30 x 40');
});

for (const [name, size] of [['phone', { width: 360, height: 740 }], ['tablet', { width: 820, height: 1180 }], ['desktop', { width: 1280, height: 800 }]]) {
  test(`${name}: accessible, no sideways scrolling, big enough targets`, async ({ page }) => {
    await page.setViewportSize(size);
    await openApp(page);
    await page.click('summary');
    await page.click('#build');
    await expect(page.locator('#pattern')).toBeVisible();
    const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
    expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target)}`)).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    const small = await page.locator('button:visible, select:visible, summary, .slider input, .choices label').evaluateAll((all) =>
      all.filter((el) => el.getBoundingClientRect().height < 44).map((el) => el.id || el.textContent),
    );
    expect(small).toEqual([]);
  });
}

test('on a phone the preview stays in view while the controls scroll', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openApp(page);
  await page.locator('#smoothing').scrollIntoViewIfNeeded();
  await page.mouse.wheel(0, 500);
  await expect(page.locator('#preview')).toBeInViewport({ ratio: 0.95 });
  expect((await page.locator('#stage').boundingBox()).height).toBeGreaterThan(300);
});

test('works by keyboard alone', async ({ page }) => {
  await openApp(page);
  await page.locator('#colors').focus();
  await page.keyboard.press('Home');
  await expect(page.locator('#colors-value')).toHaveText('Up to 4');
  await page.locator('[name=shape]').first().focus();
  await page.keyboard.press('ArrowRight');
  await expect(grid(page)).toHaveText('70 x 70');
  await page.locator('#build').focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('#pattern-title')).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.locator('#save')).toBeFocused();
});

for (const width of [360, 1280]) {
  test(`share window at ${width} px: the QR code scans, and the link can be texted or copied`, async ({ page, context, baseURL }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.setViewportSize({ width, height: 740 });
    const problems = await openApp(page, './?from=somewhere#part');
    await page.click('#share');
    const window = page.getByRole('dialog', { name: 'Share StitchCraft' });
    await expect(window).toBeVisible();
    const code = await page.locator('#share-code').evaluate((c) => {
      const { data } = c.getContext('2d').getImageData(0, 0, c.width, c.height);
      return { data: [...data], size: c.width };
    });
    expect(jsQR(new Uint8ClampedArray(code.data), code.size, code.size)?.data).toBe(baseURL);

    const sms = await page.getByRole('link', { name: 'Text the link' }).getAttribute('href');
    expect(sms).toMatch(/^sms:\?&body=/);
    expect(decodeURIComponent(sms)).toContain(baseURL);
    await page.click('#share-copy');
    await expect(page.locator('#share-note')).toHaveText('Link copied.');
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(baseURL);

    const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
    expect(violations.map((v) => v.id)).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    await page.keyboard.press('Escape');
    await expect(window).toBeHidden();
    await expect(page.locator('#share')).toBeFocused();
    expect(problems).toEqual([]);
  });
}

test('settings window: opens from the header or the estimate, and is accessible', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await openApp(page);
  const settings = page.getByRole('dialog', { name: 'Settings' });
  await page.getByRole('button', { name: 'Change price' }).click();
  await expect(page.getByLabel('Price per skein ($)')).toHaveValue('0.90');
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
  expect(violations.map((v) => v.id)).toEqual([]);
  for (const id of ['#price', '#canvas-price']) expect((await page.locator(id).boundingBox()).height).toBeGreaterThanOrEqual(44);
  await page.getByRole('button', { name: 'Done' }).click();
  await expect(settings).toBeHidden();
  await page.getByRole('button', { name: 'Settings' }).click();
  await expect(settings).toBeVisible();
  await page.mouse.click(5, 5);
  await expect(settings).toBeHidden();
});

test('16 x 20 in on the finest fabric: pages are drawn only near the screen, and the PDF is complete', async ({ page }) => {
  test.slow();
  const problems = await openApp(page);
  await page.selectOption('#size', '16x20');
  await setSlider(page, 'count', 7);
  await expect(grid(page)).toHaveText('330 x 440');
  await page.click('#build');
  await expect(page.locator('#pages .page')).toHaveCount(84);
  await expect(page.locator('#pages canvas').first()).toBeVisible();
  expect(await page.locator('#pages canvas').count()).toBeLessThan(6);
  await page.locator('.page').last().scrollIntoViewIfNeeded();
  await expect(page.locator('.page').last().locator('canvas')).toBeVisible();
  await expect.poll(() => page.locator('#pages canvas').count()).toBeLessThan(6);
  const { bytes } = await savePdf(page);
  expect(bytes.length).toBeLessThan(12e6);
  expect((await getDocument({ data: new Uint8Array(bytes), verbosity: 0 }).promise).numPages).toBe(84);
  expect(problems).toEqual([]);
});

test('color wheel: drag toward a color, press the center, or go back to true colors', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  const problems = await openApp(page);
  const look = () => page.locator('#preview').evaluate((c) => c.toDataURL());
  const original = await look();
  const wheel = page.locator('#wheel');
  await wheel.scrollIntoViewIfNeeded();
  const box = await wheel.boundingBox();
  const at = (x, y) => [box.x + box.width * (0.5 + x / 2), box.y + box.height * (0.5 + y / 2)];

  // straight down is yellow; dragging past the rim stays at full strength
  await page.mouse.move(...at(0, 0));
  await page.mouse.down();
  await page.mouse.move(...at(0, 0.5));
  await expect(page.locator('#tint-value')).toHaveText('50%');
  await expect(page.locator('#hue-value')).toHaveText('Yellow');
  await expect.poll(look).not.toBe(original);
  await page.mouse.move(...at(-1.1, 0));
  await page.mouse.up();
  await expect(page.locator('#tint-value')).toHaveText('100%');
  await expect(page.locator('#hue-value')).toHaveText('Teal');
  await page.mouse.move(...at(0.5, 0));
  await expect(page.locator('#hue-value')).toHaveText('Teal');

  await page.mouse.click(...at(0.02, 0.02));
  await expect(page.locator('#tint-value')).toHaveText('True colors');
  await expect.poll(look).toBe(original);

  // by keyboard: picking a color turns it on, and the button turns it off
  await page.locator('#hue').focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('#tint-value')).toHaveText('50%');
  await page.getByRole('button', { name: 'Back to true colors' }).press('Enter');
  await expect.poll(look).toBe(original);
  await expect(page.locator('#tint')).toBeFocused();
  expect(problems).toEqual([]);
});

test('craft toggle: sliders, preview, estimate and PDF all follow, and chosen values are kept', async ({ page }) => {
  const problems = await openApp(page);
  const look = () => page.locator('#preview').evaluate((c) => c.toDataURL());
  const before = await look();
  await page.getByRole('radio', { name: 'Needlepoint' }).check();
  await expect(grid(page)).toHaveText('90 x 120');
  expect(await look()).not.toBe(before);
  await expect(page.getByLabel('Canvas mesh')).toHaveAttribute('aria-valuetext', '18 mesh');
  await expect(page.locator('#count')).toHaveAttribute('max', '5');
  await expect(page.locator('#colors-value')).toHaveText('Up to 16');
  await expect(page.locator('#smoothing-value')).toHaveText('Medium');
  await expect(page.locator('#fact-count')).toHaveText('18 mesh');
  await page.click('#build');
  await expect(page.locator('#summary')).toContainText('on 18 mesh');
  const { name } = await savePdf(page);
  expect(name).toMatch(/^needlepoint-90x120-\d+-colors\.pdf$/);

  // remembered after a reload
  await setSlider(page, 'count', 5);
  await setSlider(page, 'colors', 9);
  await expect(grid(page)).toHaveText('120 x 160');
  await page.reload();
  await expect(grid(page)).toHaveText('120 x 160');
  await expect(page.getByRole('radio', { name: 'Needlepoint' })).toBeChecked();

  // back again: a chosen mesh becomes the nearest count, chosen colors stay, the rest resets
  await page.getByRole('radio', { name: 'Cross stitch' }).check();
  await expect(page.getByLabel('Aida count')).toHaveAttribute('aria-valuetext', '22 count');
  await expect(page.locator('#colors')).toHaveValue('9');
  await expect(page.locator('#smoothing-value')).toHaveText('Light');
  expect(problems).toEqual([]);
});

test('needlepoint has its own sizes, and a canvas price that only needlepoint counts', async ({ page }) => {
  const problems = await openApp(page);
  const size = page.locator('#size');
  await size.selectOption('11x14');
  await page.getByRole('radio', { name: 'Needlepoint' }).check();
  await expect(page.getByLabel('Finished size', { exact: true })).toHaveValue('12x12');
  await size.selectOption('5x7');
  await expect(page.locator('#estimate-detail')).toContainText('Canvas $4.13: a 9 x 11 in piece');
  const total = async () => +(await page.locator('#estimate-main').textContent()).slice(1);
  const withCanvas = await total();
  await page.click('#build');
  await expect(page.locator('#summary')).toContainText('with canvas, before tax');

  await page.getByRole('button', { name: 'Change price' }).click();
  await page.getByLabel('Canvas price per yard ($)').fill('');
  await page.getByRole('button', { name: 'Done' }).click();
  await expect(page.locator('#estimate-detail')).not.toContainText('Canvas');
  expect(await total()).toBeCloseTo(withCanvas - 4.13, 1);
  await expect(page.locator('#stale')).toBeHidden(); // a price is not a mismatch

  await page.reload();
  await ready(page);
  await expect(page.locator('#canvas-price')).toHaveValue('');
  await size.selectOption('3x3');
  await page.reload();
  await ready(page);
  await expect(size).toHaveValue('3x3');
  await page.getByRole('radio', { name: 'Cross stitch' }).check();
  await expect(size).toHaveValue('4x4');
  await expect(page.locator('#estimate-detail')).not.toContainText('Canvas');
  expect(problems).toEqual([]);
});
