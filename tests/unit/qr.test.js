import assert from 'node:assert/strict';
import { test } from 'node:test';
import jsQR from 'jsqr';
import { qrCode } from '../../site/js/qr.js';

const scan = (code) => {
  const z = 4;
  const size = (code.length + 8) * z;
  const data = new Uint8ClampedArray(size * size * 4).fill(255);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (code[Math.floor(y / z) - 4]?.[Math.floor(x / z) - 4]) data.fill(0, (y * size + x) * 4, (y * size + x) * 4 + 3);
    }
  }
  return jsQR(data, size, size)?.data;
};

test('QR codes of every length read back correctly', () => {
  const url = `https://example.github.io/${'Ab3-'.repeat(30)}`;
  for (let n = 1; n <= 106; n++) assert.equal(scan(qrCode(url.slice(0, n))), url.slice(0, n), `${n} bytes`);
  assert.throws(() => qrCode(url.slice(0, 107)), RangeError);
});

test('a smudged QR code still reads', () => {
  const url = 'https://example.github.io/StitchCraft/';
  const code = qrCode(url);
  for (let y = 11; y < 15; y++) for (let x = 12; x < 16; x++) code[y][x] = true;
  assert.equal(scan(code), url);
});
