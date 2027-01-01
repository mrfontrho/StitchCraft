// Opens a picture and shrinks it to plain pixels.
const MAX_SIDE = 900;

const viaImage = async (source) => {
  const url = source instanceof Blob ? URL.createObjectURL(source) : source;
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    return image;
  } finally {
    if (source instanceof Blob) URL.revokeObjectURL(url);
  }
};

const open = async (source) => {
  if (source instanceof Blob && self.createImageBitmap) {
    try {
      return await createImageBitmap(source, { imageOrientation: 'from-image' });
    } catch {
      // some browsers open more formats through an image element
    }
  }
  return viaImage(source);
};

/** Takes a file or address. Turns it upright, flattens it onto white and never enlarges it. */
export const openPicture = async (source) => {
  const image = await open(source);
  const w = image.naturalWidth ?? image.width;
  const h = image.naturalHeight ?? image.height;
  if (!(w > 0 && h > 0)) throw new Error('The picture has no size');
  const k = Math.min(1, MAX_SIDE / Math.max(w, h));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(w * k));
  canvas.height = Math.max(1, Math.round(h * k));
  const c = canvas.getContext('2d', { willReadFrequently: true });
  c.fillStyle = '#fff';
  c.fillRect(0, 0, canvas.width, canvas.height);
  c.imageSmoothingQuality = 'high';
  c.drawImage(image, 0, 0, canvas.width, canvas.height);
  image.close?.();
  const { width, height, data } = c.getImageData(0, 0, canvas.width, canvas.height);
  return { width, height, data };
};
