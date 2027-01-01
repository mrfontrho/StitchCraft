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

let held = null; // a finished file waiting for a second press, {id, file}

/**
 * `id` is anything that changes when the file would. Returns 'saved', 'cancelled' if the person closed
 * the share sheet, or 'ready' if the browser wants one more press before it will share.
 */
export const savePdf = async ({ id, name, drawers, art, onPage }) => {
  const again = held?.id === id;
  const file = again
    ? held.file
    : new File(await writePdf(drawers, jpegOf(art), onPage), name, { type: 'application/pdf' });
  held = null;
  // downloads are unreliable inside an installed iPhone or iPad app, so share there
  if (isAppleTouch() && isInstalled() && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return 'saved';
    } catch (error) {
      if (error.name === 'AbortError') return 'cancelled';
      // sharing must follow a press closely, and a big pattern can take longer than that to make
      if (error.name === 'NotAllowedError' && !again) {
        held = { id, file };
        return 'ready';
      }
    }
  }
  download(file);
  return 'saved';
};
