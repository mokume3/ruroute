# Changelog

## 1.1.0

### Minor Changes

- 46685de: - Added `type.withDefault(T, value)` for query values. A key wrapped in it can be omitted, and `value` is used when the key is omitted or `undefined` (an empty array is still not output). Keys with a default always appear in the inferred URL type. `type.withDefault` cannot be used in `params` or `hash`.
  - Each method uses only the defaults defined in its own `query`. Calling a route directly uses the defaults of `get`.
  - Added the `DefaultSchema` type, returned by `type.withDefault`.
  - The bundle is about 390 B larger (minified), and `defineRoutes` is about 16% slower for `type.route` routes because it collects the defaults of each method. Calling routes without defaults works as before.

## 1.0.0

### Major Changes

- a496796: - Optimized query string serialization by lazily creating `URLSearchParams` and skipping `sort()` when only a single key is present.
  - Added the `RouteMethod` and `RoutesByMethod` type utilities.
  - **Breaking (types only):** Route keys containing `?` are now a type error, including keys with a fixed query such as `/search?lang=ja` and optional-param-like keys such as `/users/[id?]`. Passing `query` to such a key produced two `?` in the URL. To migrate, define the query in `query` (use `type.literal` for a fixed value) and rename `[id?]` params to `[id]`. Runtime behavior is unchanged.
  - Added variadic path params: `[...slug]` (required) and `[[...slug]]` (omittable). Define them with `type.array(...)`; each element is encoded with `encodeURIComponent` and joined with `/`, and the preceding `/` is removed when the array is empty or omitted (except the second `/` of `://`: `'/[[...s]]'` with the `baseUrl` `'myapp://'` and `[]` builds `'myapp://'`). A variadic param that does not directly follow a `/` (such as `/a-[...p]`) is a type error.
  - When there is no `baseUrl` and the built URL would be empty, `'/'` is returned instead. This also affects dynamic routes without variadic params: for the key `[id]` with `id: ''`, the URL used to be `''` and is now `'/'`.
  - **Breaking:** `[...slug]` used to be treated as a regular path param named `...slug`. It is now a variadic param, so its value must be an array; a string or number passed to it is ignored at runtime instead of being output. To migrate, define it with `type.array(...)` and pass an array.

## 0.7.0

### Minor Changes

- d5731ee: - Added the `patch`, `head`, and `options` methods to `type.route()`.
  - Added the `RouteParams`, `RouteQuery`, `RouteHash`, and `RouteUrl` type utilities.
  - Fixed a type error when passing a variable whose type has `readonly` optional keys (identical to the query definition) as `query`.
  - `defineRoutes` and the `type.*` functions are now marked with `@__NO_SIDE_EFFECTS__`, so bundlers can drop route definitions that are never used.

### Patch Changes

- 26fa55b: Building URLs is about 1.6x faster when path params and hashes contain only characters that need no encoding (such as numeric IDs and slugs). Values that need encoding are 10–20% slower, and the bundle is 14 B larger. Defining `type.empty` routes is slightly faster.

## 0.6.0

### Minor Changes

- bf02872: JSDoc written on query keys and on `hash` in route definitions now shows up on the call arguments (`query` / `q` keys, `hash` / `h`). Showing it on `params` keys and on `h` requires TypeScript 7.1 or later.

### Patch Changes

- c88ee74: `defineRoutes` is about 20% faster, building URLs with a query is slightly faster, and the bundle is about 35 B smaller.

## [0.5.0] - 2026-11-01

### Breaking Changes
- Redesigned the library interface around route definitions. `ruroute()`, `createRuroute()` and the template string syntax (`:name`, `?key`, `#hash`) have been removed (see "Migrating from 0.4" in the README).
- Path params are now written as `[name]` in route paths.
- Query keys are now sorted in the output URL.

### Added
- `defineRoutes({ baseUrl?, routes })` creates typed URL builders keyed by path.
- `type.*` markers (`empty`, `string`, `number`, `boolean`, `literal`, `union`, `custom`, `array`, `optional`, `route`) describe params, query and hash per HTTP method (`get` / `post` / `put` / `delete`).
- The URL return type is inferred from the passed query and hash (e.g. `` `…/users?page=${string}` ``).
- Custom URL schemes.
- Type errors for mismatches between `[name]` path segments and `params`, for typos in `type.route()`, and for keys that are not paths when `baseUrl` is set.
- Shorthand argument keys `p` / `q` / `h`, and omission of the argument object when nothing is required.
- Array query values that repeat the key (`tag=a&tag=b`).
- Type utilities `RoutePath` and `RouteArgs`, and public types `Schema`, `Infer`, `Empty`, `Route`, `RouteDef` and `Routes`.
- `ruroute/type` subpath export. `type.*` markers are tree-shakable.
- Benchmarks and bundle size comparison with routopia (`docs/benchmark.md`).

### Changed
- Faster URL building.
- Upgraded the toolchain to TypeScript 7, Vitest 5, tsdown 0.23 and Biome 2.6.
- Switched the code style to single quotes without semicolons.

## [0.3.0] - 2026-06-30

### Changed
- Added comprehensive type-check tests for union-typed path and hash parameters.
- Relaxed route parameter typing in `src/types.ts` so path and hash parameters now accept `string | number | boolean`.
- Updated type-level validation expectations in `tests/types.test-d.ts` to match the new parameter flexibility.
- Added this changelog file to the repository and started tracking release notes.

## [0.2.0] - 2026-06-30

### Added
- Added a README example for multiline template literals.
- Added tests for parsing query templates with line breaks and generating URLs.
- Added bundle size verification tests.

### Changed
- Improved parameter trimming behavior in `parser.ts`.
- Strengthened type definitions in `types.ts`.
- Reorganized settings in `tsdown.config.ts`.

## [0.1.0] - 2026-06-30

### Added
- Added type-check tests and introduced `vitest.config.ts`.
- Added test cases that were previously uncovered.

### Changed
- Reorganized the test setup and improved both type-check and runtime test coverage.
- Improved URL building logic in `builder.ts`.
- Added the default `ruroute` instance in `index.ts`.
- Updated `package.json`, `pnpm-lock.yaml`, and AGENTS.md to streamline checks and dependencies.

## [0.0.1] - 2026-06-29

### Added
- Initial release.
- Added the `prefix` option to `createRuroute`.
- Expanded the README with features, installation, usage examples, and API details.

### Changed
- Included initial bug fixes and test improvements.
