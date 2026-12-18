---
'ruroute': minor
---

- Added `type.withDefault(T, value)` for query values. A key wrapped in it can be omitted, and `value` is used when the key is omitted or `undefined` (an empty array is still not output). Keys with a default always appear in the inferred URL type. `type.withDefault` cannot be used in `params` or `hash`.
- Each method uses only the defaults defined in its own `query`. Calling a route directly uses the defaults of `get`.
- Added the `DefaultSchema` type, returned by `type.withDefault`.
- The bundle is about 390 B larger (minified), and `defineRoutes` is about 16% slower for `type.route` routes because it collects the defaults of each method. Calling routes without defaults works as before.
