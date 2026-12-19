Language: [🇺🇸](./README.md) [🇯🇵](./README.ja.md)

[![GitHub Release](https://img.shields.io/github/v/release/mokume3/ruroute)](https://github.com/mokume3/ruroute/releases)
[![license](https://img.shields.io/github/license/mokume3/ruroute)](https://github.com/mokume3/ruroute/blob/main/LICENSE)
[![minzip](https://badgen.net/bundlephobia/minzip/ruroute)](https://bundlephobia.com/package/ruroute)
[![dependencies](https://badgen.net/bundlephobia/dependency-count/ruroute)](https://bundlephobia.com/package/ruroute)
[![CI](https://github.com/mokume3/ruroute/actions/workflows/ci.yml/badge.svg)](https://github.com/mokume3/ruroute/actions/workflows/ci.yml)
[![Publish](https://github.com/mokume3/ruroute/actions/workflows/publish.yml/badge.svg)](https://github.com/mokume3/ruroute/actions/workflows/publish.yml)
[![Deploy](https://github.com/mokume3/ruroute/actions/workflows/deploy.yml/badge.svg)](https://github.com/mokume3/ruroute/actions/workflows/deploy.yml)
[![Coverage](https://mokume3.github.io/ruroute/coverage/badge.svg)](https://mokume3.github.io/ruroute/coverage)

# ruroute

> A TypeScript library that builds type-safe URLs from route definitions

## ✨ Features

- 🔒 Type-safe route definitions, down to path params, query and hash
- 🎯 The returned URL is inferred as a template literal type
- 🪶 No dependencies. Unused `type.*` markers are removed by tree shaking
- ⚡ Low runtime cost ([benchmark](#-benchmark))
- 📝 JSDoc written in the definitions shows up on call arguments
- 🌐 Supports a base URL, absolute URLs and custom schemes (`myapp://…`)

## 🚀 Getting Started

### 1. Install

```bash
pnpm add ruroute
```

### 2. Define Routes

```ts
import { defineRoutes, type } from 'ruroute'

export const routes = defineRoutes({
  routes: {
    '/users': type.route({
      get: { query: { page: type.optional(type.number) } },
      post: type.empty,
    }),
    '/users/[id]': type.route({
      get: { params: { id: type.number } },
    }),
  },
})
```

### 3. Use Routes

```ts
import { routes } from './routes'

routes['/users']()
routes['/users'].get()
routes['/users'].post()
// => '/users'

routes['/users']({ query: { page: 2 } })
// => '/users?page=2'

routes['/users/[id]']({ params: { id: 123 } })
// => '/users/123'
```

> [!TIP]
> The return value is inferred as a template literal type.  
> For example, the type of `routes['/users/[id]']({ params: { id: 123 } })` is `` `/users/${number}` ``.  
> To receive it as `string`, add a type annotation: `const url: string = routes['/users/[id]']({ params: { id: 123 } })`

## 📘 Why ruroute?

A library focused on declaring routes in one place and getting typed URL builders from them. Its main characteristics:

- Schemas are written as values such as `type.number`, so no type assertions are needed
- Calling a route directly returns the GET URL, and argument keys can be shortened to `p` / `q` / `h`
- JSDoc written in the definitions carries over to call arguments
- Runtime work is kept light, making URL building and route definition fast

It fits cases like:

- Managing endpoints of third-party APIs without an SDK, or links to external sites
- Managing custom scheme URLs (e.g. `myapp://items/1`)
- Managing API URLs in projects that don't use code generation such as OpenAPI Generator
- Making internal links type-safe in a simple way

## 📖 API Reference

- [No Parameters](#no-parameters)
- [Path Parameters](#path-parameters)
- [Query Parameters](#query-parameters)
- [Hash](#hash)
- [Schema Types](#schema-types)
- [Base URL](#base-url)
- [Shorthand](#shorthand)
- [JSDoc](#jsdoc)
- [Type Utilities](#type-utilities)
- [URL Encoding](#url-encoding)

### No Parameters

- Use `type.empty` for methods that take no parameters
- Methods are `get` / `post` / `put` / `patch` / `delete` / `head` / `options`. Any other key is a type error
- Only the defined methods are available as `.get` / `.post` / `.put` / `.patch` / `.delete` / `.head` / `.options`
- `'/path': type.empty` makes a GET-only route ([Shorthand](#shorthand))

```ts
import { defineRoutes, type } from 'ruroute'

const routes = defineRoutes({
  routes: {
    '/items': type.route({
      get: type.empty,
      post: type.empty,
      put: type.empty,
      delete: type.empty,
    }),
  },
})

routes['/items'].get()
routes['/items'].post()
routes['/items'].put()
routes['/items'].delete()
// => all '/items'
```

### Path Parameters

- Wrap a segment in `[]`, like `[name]`
- Define the values in `params`. Any type that satisfies `string` / `number` can be used ([Schema Types](#schema-types))
- `[name]` in the path and the `params` keys are checked against each other at definition time. Missing or extra keys are type errors
- Define the path params in every method of the route
- Values are encoded with `encodeURIComponent`

```ts
import { defineRoutes, type } from 'ruroute'

const routes = defineRoutes({
  routes: {
    '/users/[id]': type.route({
      get: { params: { id: type.number } },
      delete: { params: { id: type.number } },
    }),
    '/orgs/[org]/repos/[repo]': type.route({
      get: { params: { org: type.string, repo: type.string } },
    }),
  },
})

routes['/users/[id]']({ params: { id: 123 } })
// => '/users/123'

routes['/users/[id]']({ params: { id: 'abc' } })
//                                ^^
// Error: string is not assignable to number

routes['/orgs/[org]/repos/[repo]']({ params: { org: 'mokume3', repo: 'my repo' } })
// => '/orgs/mokume3/repos/my%20repo'

routes['/users/[id]']()
//                   ^^
// Error: path params cannot be omitted
```

```ts
defineRoutes({
  routes: {
    // Error: no params for [id] in the path
    '/users/[id]': type.route({
      get: { params: { userId: type.number } },
    }),
  },
})
```

#### Variadic path parameters

- `[...slug]` (required) and `[[...slug]]` (omittable) accept an array of `string | number`. Define them with `type.array(...)`
- Each element is encoded with `encodeURIComponent` and joined with `/`. The `/` before the placeholder is removed when the array is empty or omitted
- `[[...slug]]` can also be defined with `type.optional(type.array(...))`. If every key of `params` is optional, `params` itself can be omitted
- A variadic param must come right after a `/`. Something like `'/a-[...p]'` is a type error
- An empty array passed to `[...slug]` is not rejected (no runtime validation)
- When there is no baseUrl and the whole URL ends up empty (such as omitting `'/[[...slug]]'`), the result is `'/'`

```ts
const routes = defineRoutes({
  routes: {
    '/docs/[[...slug]]': type.route({
      get: { params: { slug: type.array(type.string) } },
    }),
    '/files/[...path]': type.route({
      get: { params: { path: type.array(type.union([type.string, type.number])) } },
    }),
  },
})

routes['/docs/[[...slug]]']({ params: { slug: ['a', 'b c'] } })
// => '/docs/a/b%20c'

routes['/docs/[[...slug]]']({ params: { slug: [] } })
// => '/docs'

routes['/docs/[[...slug]]']()
// => '/docs'

routes['/files/[...path]']({ params: { path: ['a/b', 1] } })
// => '/files/a%2Fb/1'

routes['/files/[...path]']()
//                       ^^
// Error: [...path] cannot be omitted
```

### Query Parameters

- Define the values in `query`. `string` / `number` / `boolean` and arrays of them can be used
- Keys wrapped in `type.optional(...)` can be omitted when calling
- Keys wrapped in `type.withDefault(T, value)` can also be omitted. When omitted or `undefined`, `value` is used
- If there are no required keys, the argument itself can be omitted
- Passing a key that isn't defined is a type error
- Arrays repeat the key (`tags=a&tags=b`). `undefined` keys (except `type.withDefault` keys, which output their default) and empty arrays are not output
- Keys with `type.withDefault` always appear in the return type

```ts
import { defineRoutes, type } from 'ruroute'

const routes = defineRoutes({
  routes: {
    '/search': type.route({
      get: {
        query: {
          q: type.string,
          page: type.optional(type.number),
          exact: type.optional(type.boolean),
          tags: type.optional(type.array(type.string)),
        },
      },
    }),
    '/posts': type.route({
      get: { query: { page: type.optional(type.number) } },
    }),
  },
})

routes['/search']({ query: { q: 'type safe', page: 2, tags: ['ts', 'url'] } })
// => '/search?page=2&q=type%20safe&tags=ts&tags=url'

routes['/search']()
//               ^^
// Error: cannot be omitted because the query q is required

routes['/search']({ query: { q: 'url', sort: 'new' } })
//                                     ^^^^
// Error: sort is not defined

routes['/posts']()
// => '/posts'
```

```ts
import { defineRoutes, type } from 'ruroute'

const routes = defineRoutes({
  routes: {
    '/users': type.route({
      get: {
        query: {
          page: type.withDefault(type.number, 1),
          sort: type.withDefault(type.literal(['name', 'date']), 'name'),
        },
      },
    }),
  },
})

routes['/users']()
// => '/users?page=1&sort=name'

routes['/users']({ query: { page: 3 } })
// => '/users?page=3&sort=name'
```

> [!TIP]
> Query keys are sorted in the output, so the same values always produce the same URL. This works as-is with SWR or TanStack Query, which use URLs as cache keys. The return type follows the sorted order too.

### Hash

- Define the value in `hash`. Any type that satisfies `string` / `number` can be used
- Narrowing the candidates with a union of literal types is safer, but `type.string` accepts anything
- Unless wrapped in `type.optional(...)`, it cannot be omitted when calling
- No `#` is added for `undefined` or an empty string

```ts
import { defineRoutes, type } from 'ruroute'

const routes = defineRoutes({
  routes: {
    '/docs': type.route({
      get: { hash: type.optional(type.literal(['install', 'usage'])) },
    }),
    '/faq': type.route({
      get: { hash: type.string },
    }),
  },
})

routes['/docs']({ hash: 'usage' })
// => '/docs#usage'

routes['/docs']({ hash: 'unknown' })
//                ^^^^
// Error: 'unknown' is not assignable to 'install' | 'usage'

routes['/docs']()
// => '/docs'

routes['/faq']()
//            ^^
// Error: hash cannot be omitted
```

### Schema Types

| Type | TS type | params | query | hash |
|---|---|:---:|:---:|:---:|
| `type.string` | `string` | ✅ | ✅ | ✅ |
| `type.number` | `number` | ✅ | ✅ | ✅ |
| `type.boolean` | `boolean` | – | ✅ | – |
| `type.literal([...])` | union of the values | ✅ | ✅ | ✅ |
| `type.union([...])` | union of the element types | ✅ | ✅ | ✅ |
| `type.custom<T>()` | `T` | ✅ | ✅ | ✅ |
| `type.array(T)` | `readonly T[]` | ✅¹ | ✅ | – |
| `type.optional(T)` | `T \| undefined` (the key can be omitted) | ✅² | ✅ | ✅ |
| `type.withDefault(T, value)` | `T \| undefined` (the key can be omitted, and `value` is used) | – | ✅ | – |

- ¹ In params, only for variadic path params (`[...x]` / `[[...x]]`). `T` must be a subtype of `string | number`
- ² In params, only as `type.optional(type.array(...))` for `[[...x]]`
- `type.custom<T>()` lets you use branded types or existing union types as they are. `T` must be a subtype of `string | number` for params / hash, and of `string | number | boolean` for query
- `type.withDefault` cannot be combined with `type.optional`, since the key can already be omitted. `value` must match `T`
- Values are not validated at runtime. `type.*` are markers for types only, and at runtime they are all the same empty object, except `type.withDefault`, which holds its default value

```ts
import { defineRoutes, type } from 'ruroute'

type UserId = string & { readonly __brand: 'UserId' }

const routes = defineRoutes({
  routes: {
    '/users/[id]/posts': type.route({
      get: {
        params: { id: type.custom<UserId>() },
        query: {
          sort: type.optional(type.literal(['new', 'popular'])),
          limit: type.optional(type.union([type.number, type.literal(['all'])])),
        },
      },
    }),
  },
})

declare const userId: UserId

routes['/users/[id]/posts']({ params: { id: userId }, query: { sort: 'new', limit: 'all' } })
// => '/users/<userId>/posts?limit=all&sort=new'
```

### Base URL

- When `baseUrl` is set, it is prepended to each route key
- When `baseUrl` ends with `/` and the key starts with `/`, one trailing `/` is removed from `baseUrl`
- When `baseUrl` is set, keys must be paths starting with `/` (but not `//`). Otherwise it is a type error
- Without `baseUrl`, keys can be absolute URLs or custom scheme URLs as they are

```ts
import { defineRoutes, type } from 'ruroute'

const api = defineRoutes({
  baseUrl: 'https://api.example.com',
  routes: {
    '/users': type.empty,
  },
})

api['/users']()
// => 'https://api.example.com/users'

const app = defineRoutes({
  baseUrl: 'myapp://',
  routes: {
    '/items/[id]': type.route({ get: { params: { id: type.number } } }),
  },
})

app['/items/[id]']({ params: { id: 1 } })
// => 'myapp://items/1'

const links = defineRoutes({
  routes: {
    'https://github.com/[owner]/[repo]': type.route({
      get: { params: { owner: type.string, repo: type.string } },
    }),
    'myapp://settings': type.empty,
  },
})

links['https://github.com/[owner]/[repo]']({ params: { owner: 'mokume3', repo: 'ruroute' } })
// => 'https://github.com/mokume3/ruroute'
```

```ts
defineRoutes({
  baseUrl: 'https://api.example.com',
  routes: {
    // Error: 'baseUrl を指定したときはキーを / で始まるパスにしてください'
    // (when baseUrl is set, keys must be paths starting with /)
    users: type.empty,
  },
})
```

### Shorthand

- `'/path': type.empty` makes a GET-only route. Calling `type.route()` with no arguments is the same
- Calling a route directly returns the same URL as `.get`. Routes without GET cannot be called directly
- Argument keys can be written as `p` / `q` / `h` instead of `params` / `query` / `hash`. Passing the same item both ways is a type error

```ts
import { defineRoutes, type } from 'ruroute'

const routes = defineRoutes({
  routes: {
    '/health': type.empty,
    // = '/health': type.route({ get: type.empty })

    '/users/[id]': type.route({
      get: {
        params: { id: type.number },
        query: { tab: type.optional(type.literal(['posts', 'likes'])) },
        hash: type.optional(type.string),
      },
    }),
  },
})

routes['/health']()
routes['/health'].get()
// => '/health'

routes['/users/[id]']({ p: { id: 1 }, q: { tab: 'posts' }, h: 'top' })
routes['/users/[id]'].get({ params: { id: 1 }, query: { tab: 'posts' }, hash: 'top' })
// => '/users/1?tab=posts#top'

routes['/users/[id]']({ params: { id: 1 }, p: { id: 2 } })
//                    ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
// Error: params and p cannot be passed together
```

### JSDoc

- JSDoc written on `params` / `query` keys and on `hash` also shows up on call arguments
- It shows up with the shorthand `p` / `q` too. It shows up on `h` only in TypeScript 7.1 and later

```ts
import { defineRoutes, type } from 'ruroute'

const routes = defineRoutes({
  routes: {
    '/users': type.route({
      get: {
        query: {
          /** 1-based page number */
          page: type.optional(type.number),
        },
      },
    }),
  },
})

routes['/users']({ query: { page: 2 } })
//                          ^^^^
// Hovering shows "1-based page number"
```

### Type Utilities

- `RoutePath<T>`: a union of the route paths
- `RouteMethod<T, P>`: a union of HTTP methods defined for path `P` (for a union of paths, the methods common to all of them)
- `RoutesByMethod<T, M>`: a union of route paths that define method `M`
- `RouteArgs<T, P, M>`: the call argument type for path `P` and method `M`. `never` for methods with no arguments
- `RouteParams<T, P, M>` / `RouteQuery<T, P, M>` / `RouteHash<T, P, M>`: the type of the value passed as `params` / `query` / `hash`. `undefined` is not included even when the value can be omitted. `never` for methods that do not define that part
- `RouteUrl<T, P, M>`: the type of the returned URL. For methods with a query or hash, the return value of any call is assignable to it
- `ValidRoutes<R, B>`: validates route definitions. Use it for the argument of a function that wraps `defineRoutes`
- `Schema` / `Infer` / `Empty` / `Route` / `RouteDef` / `Routes` / `RoutesConfig` are also exported

```ts
import type { RouteArgs, RouteParams, RoutePath, RouteUrl } from 'ruroute'

type Path = RoutePath<typeof routes>
// => '/users' | '/users/[id]'

type Args = RouteArgs<typeof routes, '/users/[id]', 'get'>
// => the call argument type, such as { params: { id: number } } | { p: { id: number } }

type Params = RouteParams<typeof routes, '/users/[id]', 'get'>
// => { id: number }

type Url = RouteUrl<typeof routes, '/users/[id]', 'get'>
// => `/users/${number}`
```

### URL Encoding

| Part | Rule |
|---|---|
| baseUrl | Joined with the key. When baseUrl ends with `/` and the key starts with `/`, one trailing `/` is removed from baseUrl (`myapp://` + `/items` → `myapp://items`) |
| params | `[name]` is replaced with `encodeURIComponent(String(value))`. For `[...name]` / `[[...name]]`, each element is encoded the same way and joined with `/`. When the array is empty or omitted, the `/` before it is removed too (`/docs/[[...slug]]` + `[]` → `/docs`), except the second `/` of `://` (`myapp://` + `/[[...slug]]` + `[]` → `myapp://`). A value that is not an array outputs nothing |
| query | Built with `URLSearchParams`, with keys sorted and spaces as `%20`. `undefined` keys and empty arrays are not output. Arrays repeat the key. No `?` when empty |
| hash | `#` + `encodeURIComponent(String(value))`. Not added for `undefined` or an empty string |

## 🚫 Unsupported

- Optional path params (`[id?]`)
- Methods other than `get` / `post` / `put` / `patch` / `delete` / `head` / `options` (such as `trace`)
- A `mock` method for tests
- URL parsing and runtime value validation
- `?` in route keys (define query parameters in `query`)
- IPv6 literal hosts in keys (`http://[::1]/…`). They work in baseUrl

If you need a `mock` method for tests, [routopia](https://github.com/yKicchan/routopia) is a better fit.

## 📊 Benchmark

Compared with [routopia](https://github.com/yKicchan/routopia) 1.2.4 (speed measured on 2026-12-19, bundle size on 2026-12-20). See [docs/benchmark.md](./docs/benchmark.md) (in Japanese) for the method and details.

| Case | ruroute / routopia |
|---|---:|
| No parameters | 7.69x |
| Path params + hash | 7.35x |
| Variadic params | 6.69x |
| Query (with arrays) | 2.45x |
| params + query + hash | 2.53x |
| Absolute URL keys | 8.95x |
| Route definition (100 routes) | 4.06x |

| Bundle (define 3 routes and call them 4 times) | minified | gzip | brotli |
|---|---:|---:|---:|
| ruroute | 1,836 B | 984 B | 892 B |
| routopia | 2,108 B | 881 B | 782 B |

## 📝 License

[MIT](./LICENSE)
