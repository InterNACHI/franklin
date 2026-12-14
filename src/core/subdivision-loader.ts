// Loads subdivision lists outside the base bundle on demand: every country's
// regions except the US and Canada, and lists below them, such as Chilean
// comunas. The UMD builds replace this module with subdivision-loader.umd.ts.
export { default } from '../data/subdivisions';
