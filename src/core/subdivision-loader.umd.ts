// The UMD builds use this in place of subdivision-loader.ts: a single script
// cannot load chunks, so it includes every country's region list and leaves
// the fields below them, such as Chilean comunas, as free text.
export { default } from '../data/subdivisions.umd';
