# @internachi/franklin-standalone

## 0.8.1

### Patch Changes

- 1d44707: Fix an error thrown when `<Address>` unmounts, which happened whenever `onChange` was omitted or returned a value.
- Updated dependencies [1d44707]
  - @internachi/franklin@0.8.1

## 0.8.0

### Minor Changes

- 5bf0b0f: Ship ES modules and a UMD script only. The CommonJS build is gone, so `require('@internachi/franklin')` now needs Node 20.19 or later, which can `require()` ES modules. React 18 and 19 are now supported alongside React 17.

### Patch Changes

- Updated dependencies [5bf0b0f]
  - @internachi/franklin@0.8.0
