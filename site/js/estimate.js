// Fabric counts, strands, skeins, yards and cost.
export const AIDA = [6, 8, 11, 14, 16, 18, 20, 22];
/** Common ready-made frame sizes in inches, [short side, long side]. */
export const SIZES = [
  [4, 4], [4, 6], [5, 7], [6, 6], [8, 8], [8, 10], [9, 12], [11, 14], [12, 12], [12, 16], [16, 16], [16, 20],
];
export const DEFAULT_SIZE = '5x7';
const STRANDS = { 6: 6, 8: 4, 11: 3, 14: 2, 16: 2, 18: 2, 20: 1, 22: 1 };
const YARDS_PER_SKEIN = 8.7;

/** Average US shelf price of one DMC skein at five stores, checked January 2027 ($0.76 to $1.15). */
export const TYPICAL_PRICE = '0.90';

export const strandCount = (count) => STRANDS[count];

/** One skein covers about 1,800 stitches at 14 count with 2 strands. */
export const stitchesPerSkein = (count) => Math.round((((1800 * count) / 14) * 2) / STRANDS[count] / 50) * 50;

/** Whole skeins to buy, and yards of six-strand floss actually used. */
export const estimate = (pattern) => ({
  skeins: pattern.palette.reduce((sum, t) => sum + t.skeins, 0),
  yards: Math.max(1, Math.round((pattern.grid.length / stitchesPerSkein(pattern.count)) * YARDS_PER_SKEIN)),
});

/** Reads a typed price. Returns 0, meaning no price, for anything invalid. */
export const parsePrice = (text) => {
  const m = /^\$?\s*(\d+(?:[.,]\d*)?|[.,]\d+)$/.exec(String(text).trim());
  const v = m ? parseFloat(m[1].replace(',', '.')) : 0;
  return v > 0 && v < 1000 ? v : 0;
};
