---
"@internachi/franklin": minor
---

Rebuild Franklin on a framework-neutral core, with country data from commerceguys/addressing, the library behind Laravel Addressing, so the browser and the server agree on fields, required rules, and subdivision codes.

- `@internachi/franklin` exports the React `<Address>` component, `@internachi/franklin/element` registers the `<franklin-address>` custom element for pages without React, and `@internachi/franklin/core` exports the rules both are built on. All three ship TypeScript types.
- Labels follow each country: "Postcode" in the UK and Crown Dependencies, "Parish" in Jersey, and "Region" and "Commune" in Chile. Chile's regions are listed north to south, and each region has a comuna list.
- Postal codes are normalized when a field loses focus (`5482kl` becomes `5482 KL`) and checked with a clear message. Where commerceguys narrows the pattern by region, such as each Colombian department, the region's pattern applies. `validateField()` takes the address as its first argument for that reason.
- Country detection uses the time zone's own country and the browser's languages, and runs after mounting, so server-rendered pages hydrate cleanly.
- Subdivision values are commerceguys subdivision codes.
- Pressing Back after submitting restores the address the visitor entered, which browsers often drop.
