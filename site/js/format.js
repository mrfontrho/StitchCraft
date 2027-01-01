// Plain-word formatting shared by the page and the printed pattern.
import { CRAFTS } from './estimate.js';

export const number = (v) => v.toLocaleString('en-US');
export const dollars = (v) => v.toLocaleString('en-US', { style: 'currency', currency: 'USD' });
export const plural = (n, word, many = `${word}s`) => `${number(n)} ${n === 1 ? word : many}`;
export const inches = (stitches, count) => (stitches / count).toFixed(2).replace(/\.?0+$/, '');
export const finishedSize = (p) => `${inches(p.width, p.count)} x ${inches(p.height, p.count)} in`;
export const strandText = ({ craft, count }) => plural(CRAFTS[craft].strands(count), 'strand');
export const countText = ({ craft, count }) => `${count} ${craft === 'needlepoint' ? 'mesh' : 'count'}`;
