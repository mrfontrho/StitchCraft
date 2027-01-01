// Color math shared by thread matching and the color wheel. Colors are [r, g, b] from 0 to 255.
const linear = (v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const curve = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);

/** sRGB to CIELAB (D65). */
export const toLab = ([r, g, b]) => {
  r = linear(r);
  g = linear(g);
  b = linear(b);
  const x = curve((0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047);
  const y = curve(0.2126 * r + 0.7152 * g + 0.0722 * b);
  const z = curve((0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
};

/** Squared distance between two Lab colors. */
export const distance2 = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;

export const fromHex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));

// one name for each 30 degrees of Lab hue
const HUES = ['rose', 'coral', 'orange', 'yellow', 'lime', 'green', 'teal', 'aqua', 'sky blue', 'blue', 'violet', 'pink'];
export const hueName = (hue) => HUES[Math.round(hue / 30) % 12];

/**
 * Returns a function that moves a Lab color toward one hue, by 0 to 100 percent. The picture's own
 * colors fade as the new one grows. Black and white hardly move, so the picture keeps its depth.
 */
export const shiftToward = (hue, strength) => {
  const s = strength / 100;
  const angle = (hue * Math.PI) / 180;
  const a = Math.cos(angle) * 42 * s;
  const b = Math.sin(angle) * 42 * s;
  return ([l, ca, cb]) => {
    const middle = 1 - Math.min(1, Math.abs(l - 50) / 50) ** 3;
    const keep = 1 - 0.6 * s;
    return [l, ca * keep + a * middle, cb * keep + b * middle];
  };
};
