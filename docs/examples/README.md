# Progressive enhancement examples

Each example renders real, named address inputs on the server and puts them inside `<franklin-address>`. When the script runs, the element upgrades those inputs in place. When it doesn't (JavaScript off, the script blocked or failing, an old browser), the customer still has a form that submits the same names: `shipping[country]`, `shipping[address1]`, … `shipping[postal_code]`.

| Example | Server | Renders the fallback with | Validates with |
|---|---|---|---|
| [plain-html.html](plain-html.html) | Any, or none | Hand-written HTML | Your server |
| [express/](express/server.mjs) | Node | `renderAddressHTML()` | `validateAddress()` |
| [nextjs/](nextjs/page.tsx) | Next.js App Router | `renderAddressHTML()` | `validateAddress()` |
| [laravel/](laravel/CheckoutController.php) | Laravel | laravel-addressing in a [Blade view](laravel/checkout.blade.php) | laravel-addressing's rules |

The Laravel example needs galahad/laravel-addressing 5.0 or later, which uses the same commerceguys/addressing release as Franklin. Earlier versions reject some region codes Franklin submits.

## The rules every example follows

1. **Render inputs inside the element.** The element reads its starting address from them, so it keeps what the customer typed or autofilled before the script loaded.
2. **Submit codes.** Country and region values are ISO and commerceguys subdivision codes (`US`, `CA`, `RM`, `13` for Tokyo). A text fallback may receive a name like "California"; `validateAddress()` and the Laravel example turn it into `CA`.
3. **Don't hide the element until it's defined.** `franklin-address:not(:defined) { visibility: hidden }` turns a failed script into an invisible form. Style `franklin-address[enhanced]` instead.
4. **Handle `[_refresh]`.** Without JavaScript, changing the country can't change the fields. The optional "Update address fields" button (`data-franklin-fallback`) submits `shipping[_refresh]=1`; redisplay the form with the submitted values and don't place the order. A failed validation does the same.
5. **Put the primary submit button first.** Pressing Enter clicks the form's first submit button. Add a hidden copy of "Place order" before the refresh button, as the examples do.
6. **Always validate on the server.** The browser checks are a convenience.
7. **Load the element as a module.** `<script type="module">` is skipped by browsers that can't run it, so they keep the fallback.
