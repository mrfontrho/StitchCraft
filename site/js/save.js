// Turns finished pages into a file, then shares or downloads it.
import { isAppleTouch, isInstalled } from './install.js';
import { writePdf } from './surfaces.js';

const jpegOf = (canvas) => {
  const base64 = canvas.toDataURL('image/jpeg', 0.9).split(',')[1];
  return { width: canvas.width, height: canvas.height, bytes: Uint8Array.from(atob(base64), (c) => c.charCodeAt(0)) };
};

const download = (file) => {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(file);
  link.download = file.name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
};

/** Returns false if the person closed the share sheet without choosing anything. */
export const savePdf = async (pages, art, name) => {
  const file = new File(writePdf(pages, jpegOf(art)), name, { type: 'application/pdf' });
  // downloads are unreliable inside an installed iPhone or iPad app, so share there
  if (isAppleTouch() && isInstalled() && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return true;
    } catch (error) {
      if (error.name === 'AbortError') return false;
    }
  }
  download(file);
  return true;
};
