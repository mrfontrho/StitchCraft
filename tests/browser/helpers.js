import { expect } from '@playwright/test';

/** Opens the app, waits for the first preview, and fails the test on any script error or outside request. */
export const openApp = async (page, url = './') => {
  const problems = [];
  page.on('pageerror', (e) => problems.push(`error: ${e.message}`));
  page.on('console', (m) => /Content Security Policy/i.test(m.text()) && problems.push(m.text()));
  page.context().on('request', (r) => {
    if (/^https?:/.test(r.url()) && new URL(r.url()).hostname !== 'localhost') problems.push(`outside request: ${r.url()}`);
  });
  await page.goto(url);
  await ready(page);
  return problems;
};
export const ready = (page) => expect(page.locator('#build')).toBeEnabled();

/** Makes a picture file in the browser. Returns its bytes. */
export const makePicture = async (page, width, height, type = 'image/jpeg') =>
  Buffer.from(
    await page.evaluate(
      async ([w, h, t]) => {
        const canvas = Object.assign(document.createElement('canvas'), { width: w, height: h });
        const c = canvas.getContext('2d');
        if (t === 'image/jpeg') {
          const g = c.createLinearGradient(0, 0, w, h);
          ['#c0392b', '#f1c40f', '#27ae60', '#2980b9'].forEach((color, i) => g.addColorStop(i / 3, color));
          c.fillStyle = g;
          c.fillRect(0, 0, w, h);
        }
        const blob = await new Promise((resolve) => canvas.toBlob(resolve, t));
        return [...new Uint8Array(await blob.arrayBuffer())];
      },
      [width, height, type],
    ),
  );

/** Adds camera data to a JPEG: "turn 90 degrees to view", plus a marker standing in for a location. */
export const LOCATION = 'GPS-LOCATION-51.5007N';
export const withExif = (jpeg) => {
  const tiff = Buffer.concat([
    Buffer.from('4d4d002a00000008' + '0002' + '0112000300000001' + '00060000' + '010e0002' + '00000016' + '00000026' + '00000000', 'hex'),
    Buffer.from(`${LOCATION}\0`),
  ]);
  const body = Buffer.concat([Buffer.from('Exif\0\0'), tiff]);
  const size = Buffer.alloc(2);
  size.writeUInt16BE(body.length + 2);
  return Buffer.concat([jpeg.subarray(0, 2), Buffer.from([0xff, 0xe1]), size, body, jpeg.subarray(2)]);
};

export const choose = (page, buffer, name = 'photo.jpg', mimeType = 'image/jpeg') =>
  page.locator('#file').setInputFiles({ name, mimeType, buffer });

export const setSlider = (page, id, value) =>
  page.locator(`#${id}`).evaluate((el, v) => {
    el.value = v;
    el.dispatchEvent(new Event('input', { bubbles: true }));
  }, value);

export const setPrice = async (page, text) => {
  await page.click('#settings');
  await page.fill('#price', text);
  await page.click('#settings-close');
};
