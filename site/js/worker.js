// Runs the conversion off the main thread so sliders stay smooth.
import { convert } from './convert.js';

let photo = null;
self.onmessage = ({ data }) => {
  if (data.photo) photo = data.photo;
  else self.postMessage(convert(photo, data.settings));
};
