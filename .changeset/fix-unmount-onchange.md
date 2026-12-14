---
"@internachi/franklin": patch
"@internachi/franklin-standalone": patch
---

Fix an error thrown when `<Address>` unmounts, which happened whenever `onChange` was omitted or returned a value.
