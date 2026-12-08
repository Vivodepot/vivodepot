import { laenge as laenge_ } from '@noble/hashes/utils.js';
function laengeDoc(x) { return laenge_(x); }
export const gleich = (a, b) => a === b;
export { laengeDoc as laenge };
