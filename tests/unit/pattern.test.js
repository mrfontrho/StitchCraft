import assert from 'node:assert/strict';
import { test } from 'node:test';
import { convert, SYMBOLS } from '../../site/js/convert.js';
import { costs, CRAFTS, estimate, parsePrice, stitchesPerSkein } from '../../site/js/estimate.js';
import { dollars } from '../../site/js/format.js';
import { splitSections } from '../../site/js/layout.js';
import { fromHex, shiftToward, toLab } from '../../site/js/color.js';
import { THREADS } from '../../site/js/threads.js';
import { defaults, testPhoto } from './pictures.js';

const photo = testPhoto();

test('grid sizes for a 3:4 portrait in a 7 x 7 in space', () => {
  for (const [count, w, h] of [[6, 32, 42], [14, 74, 98], [22, 116, 154]]) {
    const p = convert(photo, { ...defaults, count });
    assert.deepEqual([p.width, p.height, p.grid.length], [w, h, w * h]);
  }
});

test('the finished pattern is never longer than the chosen size', () => {
  const small = testPhoto(90, 60);
  for (const [craft, { counts, sizes }] of Object.entries(CRAFTS)) for (const count of counts) {
    for (const size of sizes) {
      for (const shape of ['full', 'square', 'tall']) {
        const p = convert(small, { ...defaults, craft, count, size, shape, colors: 4 });
        assert.ok(Math.max(p.width, p.height) / count <= size[1]);
        assert.ok(Math.min(p.width, p.height) / count <= size[0]);
      }
    }
  }
});

test('stitches per skein', () => {
  const all = (craft) => CRAFTS[craft].counts.map((count) => stitchesPerSkein({ craft, count }));
  assert.deepEqual(all('cross'), [250, 500, 950, 1800, 2050, 2300, 5150, 5650]);
  assert.deepEqual(all('needlepoint'), [450, 700, 850, 1050, 1950, 5250]);
});

test('section splits', () => {
  const ends = (n, max) => splitSections(n, max).map(([a, b]) => `${a + 1}-${b}`).join(', ');
  assert.equal(ends(32, 40), '1-32');
  assert.equal(ends(74, 40), '1-40, 41-74');
  assert.equal(ends(98, 40), '1-40, 41-80, 81-98');
  assert.equal(ends(116, 40), '1-40, 41-80, 81-116');
  assert.equal(ends(56, 50), '1-30, 31-56');
  assert.equal(ends(98, 50), '1-50, 51-98');
  assert.equal(ends(154, 50), '1-40, 41-80, 81-120, 121-154');
});

test('skeins round up for each color, then add; cost and yards follow', () => {
  const { skeins, yards } = estimate({ craft: 'cross', count: 14, grid: Array(7252), palette: Array(20).fill({ skeins: 1 }) });
  assert.equal(skeins, 20);
  assert.equal(yards, 35);
  assert.equal(dollars(skeins * 0.99), '$19.80');
  const p = convert(photo, { ...defaults, count: 6 });
  for (const t of p.palette) assert.equal(t.skeins, Math.ceil(t.stitches / 250));
});

test('price field', () => {
  for (const [text, value] of [
    ['0.99', 0.99], ['$1.25', 1.25], ['1,25', 1.25], ['$ .5', 0.5], [' 2 ', 2], ['999.99', 999.99],
    ['', 0], ['0', 0], ['-1', 0], ['abc', 0], ['1.2.3', 0], ['1,000.00', 0], ['1000', 0], ['5 each', 0],
  ]) assert.equal(parsePrice(text), value, text);
});

test('never more colors than the slider, and no repeated symbol', () => {
  for (const colors of [4, 20, 40]) {
    const { palette } = convert(photo, { ...defaults, colors, count: 22 });
    assert.ok(palette.length <= colors && palette.length > 0);
    assert.equal(new Set(palette.map((t) => t.symbol)).size, palette.length);
    assert.ok(palette.every((t, i) => !i || palette[i - 1].stitches >= t.stitches));
  }
});

test('thread table and symbols are well formed', () => {
  assert.equal(THREADS.length, 206);
  assert.equal(new Set(THREADS.map((t) => t[0])).size, 206);
  for (const [id, name, color] of THREADS) {
    assert.match(id, /^(BLANC|ECRU|\d{3,4})$/);
    assert.ok(name.trim() === name && name.length > 1);
    assert.match(color, /^#[0-9A-F]{6}$/);
  }
  assert.equal(SYMBOLS.length, 40);
  assert.equal(new Set(SYMBOLS).size, 40);
});

test('palette changes work at both ends of every setting, and repeats exactly', () => {
  for (const [hue, tint] of [[0, 0], [60, 50], [355, 100]]) {
    for (const shape of ['full', 'square', 'tall']) {
      for (const [count, size, colors, smoothing, zoom] of [[6, [4, 4], 4, 0, 1], [22, [7, 7], 40, 3, 4]]) {
        const settings = { ...defaults, hue, tint, shape, count, size, colors, smoothing, zoom };
        const first = convert(photo, settings);
        assert.ok(first.grid.every((t) => t >= 0 && t < 206), `${hue} ${tint} ${shape}`);
        assert.ok(first.palette.length <= colors);
        assert.deepEqual(convert(photo, settings), first);
      }
    }
  }
});

test('very small and very long pictures work', () => {
  for (const [w, h] of [[1, 1], [900, 3], [3, 900]]) {
    for (const [hue, tint] of [[0, 0], [60, 50], [355, 100]]) {
      const p = convert(testPhoto(w, h), { ...defaults, hue, tint, zoom: 4, panX: 100, panY: 100 });
      assert.ok(Math.min(p.width, p.height) >= 8);
    }
  }
});

test('the largest size: 16 x 20 in at 22 count', () => {
  for (const [hue, tint] of [[0, 0], [60, 50], [355, 100]]) {
    const p = convert(testPhoto(720, 900), { ...defaults, hue, tint, size: [16, 20], count: 22, colors: 40 });
    assert.deepEqual([p.width, p.height], [352, 440]);
    assert.ok(p.palette.length <= 40);
  }
  const wide = convert(testPhoto(900, 720), { ...defaults, size: [16, 20], count: 6 });
  assert.deepEqual([wide.width, wide.height], [120, 96]);
});

test('the palette moves toward the chosen color, more with strength, while light and dark stay put', () => {
  const average = (settings) => {
    const p = convert(photo, { ...defaults, colors: 40, ...settings });
    const sum = [0, 0, 0];
    for (const t of p.palette) toLab(fromHex(t.color)).forEach((v, k) => (sum[k] += (v * t.stitches) / p.grid.length));
    return sum;
  };
  const [light] = average({});
  for (const hue of [0, 90, 180, 270]) {
    const along = ([, a, b]) => a * Math.cos((hue * Math.PI) / 180) + b * Math.sin((hue * Math.PI) / 180);
    const steps = [0, 50, 100].map((tint) => average({ hue, tint }));
    assert.ok(along(steps[1]) > along(steps[0]) + 5 && along(steps[2]) > along(steps[1]) + 3, `hue ${hue}`);
    // the shift keeps lightness exactly; matching to real threads moves it a little
    for (const [l] of steps) assert.ok(Math.abs(l - light) < 10, `lightness ${l} vs ${light}`);
  }
});

test('the color shift itself keeps lightness, and leaves black and white alone', () => {
  for (let hue = 0; hue < 360; hue += 45) {
    const shift = shiftToward(hue, 100);
    for (const l of [0, 20, 50, 80, 100]) assert.equal(shift([l, 10, -10])[0], l);
    for (const l of [0, 100]) assert.ok(Math.hypot(...shift([l, 0, 0]).slice(1)) < 1e-9);
  }
});

test('needlepoint makes the same chart as cross stitch, with its own thread estimate', () => {
  const settings = { ...defaults, count: 18 };
  const cross = convert(photo, settings);
  const canvas = convert(photo, { ...settings, craft: 'needlepoint' });
  assert.deepEqual(canvas.grid, cross.grid);
  for (const t of canvas.palette) assert.equal(t.skeins, Math.ceil(t.stitches / 1950));
  assert.ok(estimate(canvas).yards > estimate(cross).yards);
  for (const { counts, start } of Object.values(CRAFTS)) assert.ok(counts.includes(start.count));
});

test('needlepoint cost is thread plus the canvas it needs; cross stitch is thread alone', () => {
  const canvas = convert(photo, { ...defaults, craft: 'needlepoint', size: [5, 7], count: 18 });
  const { skeins } = estimate(canvas);
  const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} vs ${b}`);
  // 9 x 11 in of a 36 x 40 in yard
  near(costs(canvas, 0.9, 60).canvas, (99 * 60) / 1440);
  near(costs(canvas, 0.9, 60).total, skeins * 0.9 + 4.125);
  near(costs(canvas, 0.9, 0).total, skeins * 0.9);
  assert.equal(costs(canvas, 0, 60).total, 0);
  assert.equal(costs({ ...canvas, craft: 'cross' }, 0.9, 60).canvas, 0);
});
