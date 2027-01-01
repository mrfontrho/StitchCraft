// The two crafts, with their fabrics, strands, skeins, yards and cost.

const toFifty = (v) => Math.round(v / 50) * 50;
const YARDS_PER_SKEIN = 8.7;

// fabric count -> strands of floss
const AIDA = { 6: 6, 8: 4, 11: 3, 14: 2, 16: 2, 18: 2, 20: 1, 22: 1 };

// canvas mesh -> [strands of floss, yards of thread per square inch of tent stitch]. Strands follow
// published needlepoint charts, which vary by a strand or two. Yards are published for 10, 13, 18
// and 24 mesh; 12 and 14 are in between. Checked January 2027.
const CANVAS = { 10: [10, 1], 12: [8, 1.2], 13: [7, 1.3], 14: [6, 1.4], 18: [4, 1.9], 24: [2, 2.5] };
const WASTE = 1.15;

/** `start` holds the slider settings a craft begins with. */
export const CRAFTS = {
  cross: {
    name: 'cross stitch',
    // common ready-made frame sizes in inches, [short side, long side]
    sizes: [[4, 4], [4, 6], [5, 7], [6, 6], [8, 8], [8, 10], [9, 12], [11, 14], [12, 12], [12, 16], [16, 16], [16, 20]],
    counts: Object.keys(AIDA).map(Number),
    start: { count: 14, colors: 20, smoothing: 1 },
    strands: (count) => AIDA[count],
    // one skein covers about 1,800 stitches at 14 count with 2 strands
    perSkein: (count) => toFifty((((1800 * count) / 14) * 2) / AIDA[count]),
  },
  needlepoint: {
    name: 'needlepoint',
    // common finished pieces: coasters and ornaments, small frames, then pillows
    sizes: [[3, 3], [4, 4], [4, 5], [5, 7], [8, 8], [8, 10], [10, 10], [12, 12], [12, 16], [14, 14], [16, 16], [16, 20]],
    counts: Object.keys(CANVAS).map(Number),
    // loose ends and long jumps show more on canvas, so start with fewer colors and more smoothing
    start: { count: 18, colors: 16, smoothing: 2 },
    strands: (mesh) => CANVAS[mesh][0],
    // a skein holds six strands side by side
    perSkein: (mesh) => toFifty((mesh ** 2 * YARDS_PER_SKEIN * 6) / (CANVAS[mesh][0] * CANVAS[mesh][1] * WASTE)),
  },
};
export const DEFAULT_SIZE = '5x7';

/** Average US shelf price of one DMC skein at five stores, checked January 2027 ($0.76 to $1.15). */
export const TYPICAL_PRICE = '0.90';
/** Average US price of a yard of plain or colored mono canvas, 40 in wide, at six shops, checked January 2027 ($48.50 to $69.99). */
export const TYPICAL_CANVAS_PRICE = '60.00';
const SQUARE_INCHES_PER_YARD = 36 * 40;

/** Takes a pattern, or anything with its craft and count. */
export const stitchesPerSkein = ({ craft, count }) => CRAFTS[craft].perSkein(count);

/** Whole skeins to buy, and yards of six-strand floss actually used. */
export const estimate = (pattern) => ({
  skeins: pattern.palette.reduce((sum, t) => sum + t.skeins, 0),
  yards: Math.max(1, Math.round((pattern.grid.length / stitchesPerSkein(pattern)) * YARDS_PER_SKEIN)),
});

/** Fabric or canvas to cut, in whole inches: 2 in spare on every side. */
export const cutSize = ({ width, height, count }) => [width, height].map((n) => Math.ceil(n / count + 4));

/** Dollars for thread and, for needlepoint, the piece of canvas. `total` is 0 without a skein price. */
export const costs = (pattern, price, canvasPrice) => {
  const thread = estimate(pattern).skeins * price;
  const [w, h] = cutSize(pattern);
  const canvas = price && pattern.craft === 'needlepoint' ? (w * h * canvasPrice) / SQUARE_INCHES_PER_YARD : 0;
  return { thread, canvas, total: thread + canvas };
};

/** Reads a typed price. Returns 0, meaning no price, for anything invalid. */
export const parsePrice = (text) => {
  const m = /^\$?\s*(\d+(?:[.,]\d*)?|[.,]\d+)$/.exec(String(text).trim());
  const v = m ? parseFloat(m[1].replace(',', '.')) : 0;
  return v > 0 && v < 1000 ? v : 0;
};
