---
'ruroute': minor
---

- Optimized query string serialization by lazily creating `URLSearchParams` and skipping `sort()` when only a single key is present.
- Added the `RouteMethod` and `RoutesByMethod` type utilities.
- Rejected route keys containing `?` at the type level (including optional-param-like keys such as `/users/[id?]`).
