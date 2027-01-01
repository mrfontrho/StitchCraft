// Generated test pictures, so no personal photo is ever needed.
/** Smooth color waves plus speckle: many colors, some detail. */
export const testPhoto = (width = 675, height = 900) => {
  const data = new Uint8ClampedArray(width * height * 4);
  let seed = 7;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      seed = (Math.imul(seed, 1103515245) + 12345) >>> 0;
      const speck = ((seed >>> 16) % 41) - 20;
      const u = x / width;
      const v = y / height;
      const inside = Math.hypot(u - 0.5, (v - 0.45) * 1.3) < 0.28;
      const o = (y * width + x) * 4;
      data[o] = (inside ? 215 - 120 * v : 128 + 110 * Math.sin(u * 7 + v * 3)) + speck;
      data[o + 1] = (inside ? 60 + 90 * u : 128 + 100 * Math.sin(v * 8 - u * 2)) + speck;
      data[o + 2] = (inside ? 50 : 128 + 110 * Math.cos(u * 4 + v * 6)) + speck;
      data[o + 3] = 255;
    }
  }
  return { width, height, data };
};

export const defaults = {
  craft: 'cross', shape: 'full', zoom: 1, panX: 50, panY: 50, hue: 60, tint: 0, size: [7, 7], count: 14, colors: 20, smoothing: 1,
};
