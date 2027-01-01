import assert from 'node:assert/strict';
import { test } from 'node:test';
import { convert, SYMBOLS } from '../../site/js/convert.js';
import { AIDA, SIZES, estimate, parsePrice, stitchesPerSkein } from '../../site/js/estimate.js';
import { dollars } from '../../site/js/format.js';
import { splitSections } from '../../site/js/layout.js';
import { STYLE_LABELS } from '../../site/js/styles.js';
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
  for (const count of AIDA) {
    for (const size of SIZES) {
      for (const shape of ['full', 'square', 'tall']) {
        const p = convert(small, { ...defaults, count, size, shape, colors: 4 });
        assert.ok(Math.max(p.width, p.height) / count <= size[1]);
        assert.ok(Math.min(p.width, p.height) / count <= size[0]);
      }
    }
  }
});

test('stitches per skein', () => {
  assert.deepEqual(AIDA.map(stitchesPerSkein), [250, 500, 950, 1800, 2050, 2300, 5150, 5650]);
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
  const { skeins, yards } = estimate({ count: 14, grid: Array(7252), palette: Array(20).fill({ skeins: 1 }) });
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

test('every style works at both ends of every setting, and repeats exactly', () => {
  for (const style of Object.keys(STYLE_LABELS)) {
    for (const shape of ['full', 'square', 'tall']) {
      for (const [count, size, colors, smoothing, zoom] of [[6, [4, 4], 4, 0, 1], [22, [7, 7], 40, 3, 4]]) {
        const settings = { ...defaults, style, shape, count, size, colors, smoothing, zoom };
        const first = convert(photo, settings);
        assert.ok(first.grid.every((t) => t >= 0 && t < 206), `${style} ${shape}`);
        assert.ok(first.palette.length <= colors);
        assert.deepEqual(convert(photo, settings), first);
      }
    }
  }
});

test('very small and very long pictures work', () => {
  for (const [w, h] of [[1, 1], [900, 3], [3, 900]]) {
    for (const style of Object.keys(STYLE_LABELS)) {
      const p = convert(testPhoto(w, h), { ...defaults, style, zoom: 4, panX: 100, panY: 100 });
      assert.ok(Math.min(p.width, p.height) >= 8);
    }
  }
});

test('the largest size: 16 x 20 in at 22 count, in every style', () => {
  for (const style of Object.keys(STYLE_LABELS)) {
    const p = convert(testPhoto(720, 900), { ...defaults, style, size: [16, 20], count: 22, colors: 40 });
    assert.deepEqual([p.width, p.height], [352, 440]);
    assert.ok(p.palette.length <= 40);
  }
  const wide = convert(testPhoto(900, 720), { ...defaults, size: [16, 20], count: 6 });
  assert.deepEqual([wide.width, wide.height], [120, 96]);
});
