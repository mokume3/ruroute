---
'ruroute': minor
---

- Optimized query string serialization by lazily creating `URLSearchParams` and skipping `sort()` when only a single key is present.
- Added the `RouteMethod` and `RoutesByMethod` type utilities.
- **Breaking (types only):** Route keys containing `?` are now a type error, including keys with a fixed query such as `/search?lang=ja` and optional-param-like keys such as `/users/[id?]`. Passing `query` to such a key produced two `?` in the URL. To migrate, define the query in `query` (use `type.literal` for a fixed value) and rename `[id?]` params to `[id]`. Runtime behavior is unchanged.
