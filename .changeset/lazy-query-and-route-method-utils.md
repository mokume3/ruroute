---
'ruroute': minor
---

- Optimized query string serialization by lazily creating `URLSearchParams` and skipping `sort()` when only a single key is present.
- Added the `RouteMethod` and `RoutesByMethod` type utilities.
- **Breaking (types only):** Route keys containing `?` are now a type error, including keys with a fixed query such as `/search?lang=ja` and optional-param-like keys such as `/users/[id?]`. Passing `query` to such a key produced two `?` in the URL. To migrate, define the query in `query` (use `type.literal` for a fixed value) and rename `[id?]` params to `[id]`. Runtime behavior is unchanged.
- Added variadic path params: `[...slug]` (required) and `[[...slug]]` (omittable). Define them with `type.array(...)`; each element is encoded with `encodeURIComponent` and joined with `/`, and the preceding `/` is removed when the array is empty or omitted (except the second `/` of `://`: `'/[[...s]]'` with the `baseUrl` `'myapp://'` and `[]` builds `'myapp://'`). A variadic param that does not directly follow a `/` (such as `/a-[...p]`) is a type error.
- When there is no `baseUrl` and the built URL would be empty, `'/'` is returned instead. This also affects dynamic routes without variadic params: for the key `[id]` with `id: ''`, the URL used to be `''` and is now `'/'`.
- **Breaking:** `[...slug]` used to be treated as a regular path param named `...slug`. It is now a variadic param, so its value must be an array; a string or number passed to it is ignored at runtime instead of being output. To migrate, define it with `type.array(...)` and pass an array.
