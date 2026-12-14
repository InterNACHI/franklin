---
"@internachi/franklin": minor
"@internachi/franklin-standalone": minor
---

Ship ES modules and a UMD script only. The CommonJS build is gone, so `require('@internachi/franklin')` now needs Node 20.19 or later, which can `require()` ES modules. React 18 and 19 are now supported alongside React 17.
