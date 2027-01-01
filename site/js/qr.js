// A small QR code writer: text up to 106 bytes, medium error correction (survives about 15% damage).
// No page access here, so tests can run it directly.

/** For sizes 1 to 6: [blocks, data bytes per block, check bytes per block]. */
const SIZES = [[1, 16, 10], [1, 28, 16], [1, 44, 26], [2, 32, 18], [2, 43, 24], [4, 27, 16]];
const FORMAT = 0x5412; // medium correction with mask 0, already error coded

const multiply = (a, b) => {
  let out = 0;
  for (let i = 7; i >= 0; i--) out = (out << 1) ^ ((out >> 7) * 0x11d) ^ (((b >> i) & 1) * a);
  return out;
};

/** Reed-Solomon check bytes for one block. */
const checkBytes = (data, length) => {
  const divisor = Array(length).fill(0);
  divisor[length - 1] = 1;
  for (let i = 0, root = 1; i < length; i++, root = multiply(root, 2)) {
    for (let j = 0; j < length; j++) divisor[j] = multiply(divisor[j], root) ^ (divisor[j + 1] ?? 0);
  }
  const rest = Array(length).fill(0);
  for (const byte of data) {
    const factor = byte ^ rest.shift();
    rest.push(0);
    divisor.forEach((d, i) => (rest[i] ^= multiply(d, factor)));
  }
  return rest;
};

const codewords = (bytes, [blocks, perBlock, checks]) => {
  const total = blocks * perBlock;
  const nibbles = [4, bytes.length >> 4, bytes.length & 15, ...bytes.flatMap((b) => [b >> 4, b & 15]), 0];
  const data = [];
  for (let i = 0; i < nibbles.length; i += 2) data.push((nibbles[i] << 4) | nibbles[i + 1]);
  for (let pad = 0xec; data.length < total; pad ^= 0xec ^ 0x11) data.push(pad);
  const split = Array.from({ length: blocks }, (_, i) => data.slice(i * perBlock, (i + 1) * perBlock));
  const checked = split.map((block) => checkBytes(block, checks));
  // blocks are dealt out in turn, so one smudge never ruins a single block
  const deal = (rows) => rows[0].flatMap((_, i) => rows.map((row) => row[i]));
  return [...deal(split), ...deal(checked)];
};

/** Returns rows of true (dark) and false (light), without the blank border. */
export const qrCode = (text) => {
  const bytes = [...new TextEncoder().encode(text)];
  const version = SIZES.findIndex(([blocks, perBlock]) => bytes.length + 2 <= blocks * perBlock) + 1;
  if (!version) throw new RangeError('Too long for a QR code');
  const size = 17 + version * 4;
  const grid = Array.from({ length: size }, () => Array(size).fill(null));
  const set = (x, y, dark) => {
    if (x >= 0 && y >= 0 && x < size && y < size) grid[y][x] = !!dark;
  };

  for (let i = 0; i < size; i++) {
    set(6, i, i % 2 === 0);
    set(i, 6, i % 2 === 0);
  }
  const target = (cx, cy, reach, light) => {
    for (let y = -reach; y <= reach; y++) {
      for (let x = -reach; x <= reach; x++) set(cx + x, cy + y, !light.includes(Math.max(Math.abs(x), Math.abs(y))));
    }
  };
  for (const [x, y] of [[3, 3], [size - 4, 3], [3, size - 4]]) target(x, y, 4, [2, 4]);
  if (version > 1) target(size - 7, size - 7, 2, [1]);

  for (let i = 0; i < 15; i++) {
    const bit = (FORMAT >> i) & 1;
    if (i < 8) set(size - 1 - i, 8, bit);
    else set(8, size - 15 + i, bit);
    if (i < 6) set(8, i, bit);
    else if (i < 8) set(8, i + 1, bit);
    else if (i === 8) set(7, 8, bit);
    else set(14 - i, 8, bit);
  }
  set(8, size - 8, true);

  // data snakes up and down in pairs of columns, from the bottom right
  const data = codewords(bytes, SIZES[version - 1]);
  let n = 0;
  for (let right = size - 1, up = true; right > 0; right -= 2, up = !up) {
    if (right === 6) right = 5;
    for (let i = 0; i < size; i++) {
      const y = up ? size - 1 - i : i;
      for (const x of [right, right - 1]) {
        if (grid[y][x] !== null) continue;
        const bit = (data[n >> 3] >> (7 - (n & 7))) & 1;
        n++;
        grid[y][x] = !!bit !== ((x + y) % 2 === 0);
      }
    }
  }
  return grid;
};
