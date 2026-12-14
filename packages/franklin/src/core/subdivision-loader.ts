// Loads lists below the top level, such as Chilean comunas, on demand. The
// UMD builds replace this module with subdivision-loader.umd.ts, because a
// single script cannot load chunks, so those fields stay free text there.
export { default } from '../data/subdivisions';
