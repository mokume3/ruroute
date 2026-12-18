# クエリのデフォルト値(`type.withDefault`)実装計画

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** クエリパラメータに `type.withDefault(schema, value)` でデフォルト値を設定でき、省略または `undefined` のときにその値が URL と返り値の型に反映されるようにする。

**Architecture:** `withDefault` は実行時に `{ default: value }` を返す(他の `type.*` は従来どおり共有の空オブジェクト)。`defineRoutes` は初期化時にメソッドごとのデフォルトを集め、URL ビルダーの第 4 引数として `stringifyQuery` に渡す。`stringifyQuery` は渡されたクエリを処理した後、`undefined` だったキーだけデフォルトを補う。型は、デフォルトを持たない定義では従来の計算をそのまま通し、持つ定義だけ呼び出しのクエリにデフォルトを重ねてからクエリ文字列の型を作る。

**Tech Stack:** TypeScript, tsdown, Vitest, Biome, knip

**設計書:** `docs/superpowers/specs/2026-12-17-query-default-values-design.md`

## 実行後の変更(2026-12-17)

- Task 3 の `collectQueryDefaults` の `as` は、ユーザー判断で `Empty` に `readonly query?: undefined` を足して `method?.query` と書く形に変えた。
- Task 5 のベンチで `withDefault` を使わないルートの速度低下(0.87〜0.95x)が見つかり、追加の Task 7 で実行時の形を変えた。URL ビルダーは Task 2 より前に戻し、デフォルトを持つメソッドだけ `src/utils/apply-query-defaults.ts` でクエリに重ねる。サイズ上限は 1,850 B(1,807 B)。詳細は設計書の「実行時」。

## Global Constraints

- `ruroute (usage)` の minified は 1,700 B 未満(`pnpm size`)。試作では 1,692 B で、余裕は 8 B しかない。計画のコードより大きくしないこと。
- `pnpm check:type-perf` は 300,000 instantiations 未満(試作では 256,497。変更前は 255,739)。
- `pnpm check:treeshake` が通ること(`withDefault` を使わない利用者のバンドルに `withDefault` が残らない)。
- `pnpm test:coverage` は Statements / Branches / Functions / Lines すべて 100%。
- ホットパス(呼び出しごとの処理)では `map` / `filter` / spread / `Object.keys` などを使わず、`for` / `for...in` で書く。`delete` は使わない。
- 文字列はシングルクォート。型はインターフェース優先。関数はアロー関数(既存の `function` 宣言はそのまま)。ファイル名はケバブケース。小さいユーティリティ関数は `src/utils/` に 1 ファイル 1 関数。
- コメントは「なぜ」が自明でない場合のみ。既存コメントは日本語。
- テストを実行する前に必ず `pnpm build` する(`pnpm test` は `dist` ではなく `src` を読むが、AGENTS.md の手順に従う)。
- コミットメッセージは日本語の Conventional Commits で、末尾に `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>` を付ける。push はしない。

## ファイル構成

| ファイル | 変更 | 責務 |
|---|---|---|
| `src/types.ts` | 変更 | `DefaultSchema`、params / hash での拒否、`QuerySchema`、返り値の型へのデフォルトの反映 |
| `src/type.ts` | 変更 | `withDefault` マーカー |
| `src/index.ts` | 変更 | `DefaultSchema` 型の公開 |
| `src/compile-url.ts` | 変更 | URL ビルダーの第 4 引数 `queryDefaults`、`stringifyQuery` での補完 |
| `src/utils/collect-query-defaults.ts` | 新規 | メソッド定義からデフォルトを集める |
| `src/define-routes.ts` | 変更 | メソッドごとにデフォルト付きの関数を作る |
| `tests/type.test.ts` / `tests/type.test-d.ts` | 変更 | マーカーの実行時の値と型、制約 |
| `tests/compile-url.test.ts` | 変更 | デフォルトの補完 |
| `tests/define-routes.test.ts` | 変更 | メソッドごとのデフォルト |
| `tests/url-type.test.ts` / `tests/utilities.test-d.ts` | 変更 | 返り値の型と実行時の一致、型ユーティリティ |
| `scripts/size.ts` / `scripts/check-treeshake.ts` / `bench/size/ruroute-usage.ts` / `bench/internals.bench.ts` / `AGENTS.md` | 変更 | サイズ上限・計測 |
| `README.md` / `README.ja.md` / `.changeset/query-default-values.md` | 変更・新規 | ドキュメント |

---

### Task 0: ベースラインの計測

**Files:** なし(計測結果は `node_modules/.cache/` に保存する。git 管理外)

- [ ] **Step 1: 変更前のベンチを保存する**

Run: `pnpm bench 2>&1 | tee node_modules/.cache/bench-before.txt`
Expected: 完走する(数分かかる)。Task 5 で比較に使う。

- [ ] **Step 2: 変更前の型負荷を保存する**

Run: `pnpm measure:type-perf 2>&1 | tee node_modules/.cache/type-perf-before.txt`
Expected: `| すべて | 40 | 10 | 255,739 |` 前後の行が出る。

---

### Task 1: `type.withDefault` と `DefaultSchema`、置ける場所の制約

**Files:**
- Modify: `src/types.ts:25-33`(`ParamsDef` / `QueryDef` / `HashDef` / `MethodDef`)
- Modify: `src/type.ts`
- Modify: `src/index.ts`
- Test: `tests/type.test.ts`, `tests/type.test-d.ts`

**Interfaces:**
- Produces:
  - `export interface DefaultSchema<T = unknown, D extends T = T> extends Schema<T | undefined> { readonly default: D }`(`src/types.ts`、`src/index.ts` から型として公開)
  - `export const withDefault: <S extends Schema<Scalar | readonly Scalar[]>, const D extends Infer<S>>(_inner: S, value: D) => DefaultSchema<Infer<S>, D>`(`src/type.ts`)
  - `QueryDef` の値の型 `QuerySchema`(`readonly default?: Scalar | readonly Scalar[]` を持つ)。Task 3 の `collectQueryDefaults` が `query[key].default` を読むのに使う。

- [ ] **Step 1: 実行時の値のテストを書く**

`tests/type.test.ts` の末尾に追加:

```ts
test('type.withDefault はデフォルト値を持つ', () => {
  expect(type.withDefault(type.number, 1)).toStrictEqual({ default: 1 })
  expect(type.withDefault(type.array(type.string), ['a', 'b'])).toStrictEqual({ default: ['a', 'b'] })
})
```

- [ ] **Step 2: 型のテストを書く**

`tests/type.test-d.ts` の import を変更:

```ts
import type { DefaultSchema, Infer } from '../src/types'
```

`test('各マーカーの TS 型', ...)` の後に追加:

```ts
test('type.withDefault の TS 型は省略できる値', () => {
  const page = type.withDefault(type.number, 1)
  expectTypeOf(page).toEqualTypeOf<DefaultSchema<number, 1>>()
  expectTypeOf<Infer<typeof page>>().toEqualTypeOf<number | undefined>()

  const tags = type.withDefault(type.array(type.string), ['a'])
  expectTypeOf<Infer<typeof tags>>().toEqualTypeOf<readonly string[] | undefined>()
})
```

`test('組み合わせの制約', ...)` の末尾(`type.custom<string | undefined>()` の後)に追加:

```ts
  // @ts-expect-error withDefault に optional
  type.withDefault(type.optional(type.number), 1)
  // @ts-expect-error optional に withDefault
  type.optional(type.withDefault(type.number, 1))
  // @ts-expect-error withDefault の入れ子
  type.withDefault(type.withDefault(type.number, 1), 2)
  // @ts-expect-error デフォルト値の型がスキーマと合わない
  type.withDefault(type.number, 'a')
  // @ts-expect-error literal にない値
  type.withDefault(type.literal(['name', 'date']), 'size')
  // @ts-expect-error デフォルト値に undefined
  type.withDefault(type.number, undefined)
```

`test('置ける位置の制約', ...)` の末尾に追加:

```ts
  type.route({ get: { query: { page: type.withDefault(type.number, 1) } } })
  // @ts-expect-error params に withDefault
  type.route({ get: { params: { id: type.withDefault(type.number, 1) } } })
  // @ts-expect-error [[...x]] 用の params に withDefault
  type.route({ get: { params: { rest: type.withDefault(type.array(type.string), []) } } })
  // @ts-expect-error hash に withDefault
  type.route({ get: { hash: type.withDefault(type.string, 'top') } })
```

- [ ] **Step 3: 失敗を確認する**

Run: `pnpm typecheck`
Expected: FAIL。`Property 'withDefault' does not exist` と `Module '"../src/types"' has no exported member 'DefaultSchema'`。

- [ ] **Step 4: 型を実装する**

`src/types.ts` の次の 3 行:

```ts
type ParamsDef = Record<string, Schema<ParamValue> | Schema<readonly ParamValue[] | undefined>>
type QueryDef = Record<string, Schema<QueryValue>>
type HashDef = Schema<ParamValue | undefined>
```

を置き換える:

```ts
/** A marker returned by type.withDefault. The key can be omitted, and then D is used. */
export interface DefaultSchema<T = unknown, D extends T = T> extends Schema<T | undefined> {
  readonly default: D
}

/** Rejects type.withDefault where default values are not supported. */
interface WithoutDefault {
  readonly default?: never
}

interface QuerySchema extends Schema<QueryValue> {
  readonly default?: Scalar | readonly Scalar[]
}

type ParamsDef = Record<string, Schema<ParamValue> | (Schema<readonly ParamValue[] | undefined> & WithoutDefault)>
type QueryDef = Record<string, QuerySchema>
type HashDef = Schema<ParamValue | undefined> & WithoutDefault
```

補足: 通常の params(`Schema<ParamValue>`)は `T | undefined` を受け付けないので、もともと `withDefault` を拒否する。`[[...x]]` 用と hash は `undefined` を受け付けるため、`WithoutDefault` で `default` を持つスキーマを拒否する。`ValidateMethod` で拒否するより instantiation が少ない。

- [ ] **Step 5: マーカーを実装する**

`src/type.ts` の import を変更:

```ts
import type { DefaultSchema, Empty, Infer, MethodsDef, Route, Scalar, Schema, StrictMethods } from './types'
```

`optional` の定義の後(`/** Defines a route.` の前)に追加:

```ts
/** A query value that falls back to the given value when omitted or undefined. */
/* @__NO_SIDE_EFFECTS__ */
export const withDefault = <S extends Schema<Scalar | readonly Scalar[]>, const D extends Infer<S>>(
  _inner: S,
  value: D,
): DefaultSchema<Infer<S>, D> => ({ default: value }) as DefaultSchema<Infer<S>, D>
```

`as` は、型だけに存在するシンボル `[OUTPUT]` を満たすために必要(既存の `SCHEMA` と同じ理由)。

`src/index.ts` の `export type { ... }` の先頭に `DefaultSchema,` を追加:

```ts
export type {
  DefaultSchema,
  Empty,
```

- [ ] **Step 6: 通ることを確認する**

Run: `pnpm build && pnpm typecheck && pnpm vitest run tests/type.test.ts`
Expected: typecheck はエラーなし、テストは PASS。

- [ ] **Step 7: lint と knip**

Run: `pnpm lint && pnpm knip`
Expected: エラーなし。

- [ ] **Step 8: コミット**

```bash
git add src/types.ts src/type.ts src/index.ts tests/type.test.ts tests/type.test-d.ts
git commit -m "feat: クエリのデフォルト値を表す type.withDefault を追加する

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 2: URL ビルダーでデフォルト値を補う

**Files:**
- Modify: `src/compile-url.ts`
- Test: `tests/compile-url.test.ts`

**Interfaces:**
- Consumes: なし
- Produces: `compileUrl(baseUrl, path)` が返すビルダーの型が `(params?, query?, hash?, queryDefaults?: Record<string, QueryValue>) => string` になる。Task 3 の `defineRoutes` が第 4 引数にデフォルトを渡す。

- [ ] **Step 1: テストを書く**

`tests/compile-url.test.ts` の末尾に追加:

```ts
describe('compileUrl: クエリのデフォルト値', () => {
  const DEFAULTS = { page: 1, sort: 'name' }

  test('渡さなかったキーにデフォルト値を補う', () => {
    expect(compileUrl(undefined, '/users')(undefined, undefined, undefined, DEFAULTS)).toBe('/users?page=1&sort=name')
    expect(compileUrl(undefined, '/users/[id]')({ id: 1 }, undefined, undefined, DEFAULTS)).toBe(
      '/users/1?page=1&sort=name',
    )
  })

  test('渡した値がデフォルト値より優先される', () => {
    expect(compileUrl(undefined, '/users')(undefined, { page: 3 }, undefined, DEFAULTS)).toBe('/users?page=3&sort=name')
  })

  test('undefined を渡したキーはデフォルト値になり、他のキーと並べ替える', () => {
    expect(compileUrl(undefined, '/users')(undefined, { page: undefined, keyword: 'a' }, undefined, DEFAULTS)).toBe(
      '/users?keyword=a&page=1&sort=name',
    )
  })

  test('配列のデフォルト値はキーを繰り返し、空配列を渡すとキーは付かない', () => {
    const tags = { tags: ['a', 'b'] }
    expect(compileUrl(undefined, '/x')(undefined, undefined, undefined, tags)).toBe('/x?tags=a&tags=b')
    expect(compileUrl(undefined, '/x')(undefined, { tags: [] }, undefined, tags)).toBe('/x')
  })

  test('hash と組み合わせられる', () => {
    expect(compileUrl(undefined, '/x')(undefined, undefined, 'top', { page: 1 })).toBe('/x?page=1#top')
  })
})
```

- [ ] **Step 2: 失敗を確認する**

Run: `pnpm vitest run tests/compile-url.test.ts`
Expected: FAIL。たとえば `expected '/users' to be '/users?page=1&sort=name'`。

- [ ] **Step 3: 実装する**

`src/compile-url.ts` の `UrlBuilder` に第 4 引数を足す:

```ts
type UrlBuilder = (
  params?: Record<string, ParamValue | readonly ParamValue[]>,
  query?: Record<string, QueryValue>,
  hash?: ParamValue,
  queryDefaults?: Record<string, QueryValue>,
) => string
```

パスパラメータがないときのビルダー:

```ts
    return (_params, query, hash, queryDefaults) => url + stringifyQuery(query, queryDefaults) + stringifyHash(hash)
```

パスパラメータがあるときのビルダーの引数と最後の行:

```ts
  return (params, query, hash, queryDefaults) => {
```

```ts
    return url + stringifyQuery(query, queryDefaults) + stringifyHash(hash)
```

`stringifyQuery` の先頭からループの終わりまで(`if (!search) return ''` の直前まで)を置き換える:

```ts
function stringifyQuery(query: Record<string, QueryValue> | undefined, defaults?: Record<string, QueryValue>) {
  if (query == null && !defaults) return ''
  let search: URLSearchParams | undefined
  let needsSort = false
  // 1 周目は渡されたクエリ、2 周目は渡されなかった(undefined の)キーのデフォルト値
  for (let source = query, isDefaults = false; ; source = defaults, isDefaults = true) {
    for (const key in source) {
      const value = source[key]
      if (value === undefined || (isDefaults && query?.[key] !== undefined)) continue
      if (search) needsSort = true
      else search = new URLSearchParams()
      if (Array.isArray(value)) {
        // append は値を自分で文字列化する(String() と同じ結果)
        for (const item of value) search.append(key, item as string)
      } else {
        search.append(key, value as string)
      }
    }
    if (isDefaults) break
  }
```

補足: 2 つのオブジェクトを配列にまとめて回すと呼び出しごとに配列を作るので、外側のループで参照先を切り替える。この形が試作で最も小さかった。

- [ ] **Step 4: 通ることを確認する**

Run: `pnpm build && pnpm typecheck && pnpm vitest run tests/compile-url.test.ts`
Expected: PASS。

- [ ] **Step 5: 全テストとカバレッジ**

Run: `pnpm test:coverage`
Expected: すべて PASS、4 項目とも 100%。

- [ ] **Step 6: コミット**

```bash
git add src/compile-url.ts tests/compile-url.test.ts
git commit -m "feat: URL ビルダーでクエリのデフォルト値を補う

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 3: `defineRoutes` でメソッドごとのデフォルトを渡す

**Files:**
- Create: `src/utils/collect-query-defaults.ts`
- Modify: `src/types.ts`(`interface MethodDef` を `export interface MethodDef` にする)
- Modify: `src/define-routes.ts`
- Test: `tests/define-routes.test.ts`

**Interfaces:**
- Consumes: Task 1 の `QuerySchema`(`query[key].default`)、Task 2 のビルダーの第 4 引数 `queryDefaults`
- Produces: `export const collectQueryDefaults: (method: MethodDef | Empty | undefined) => Record<string, QueryValue> | undefined`

- [ ] **Step 1: テストを書く**

`tests/define-routes.test.ts` の末尾に追加:

```ts
describe('クエリのデフォルト値', () => {
  const paged = defineRoutes({
    baseUrl: 'https://api.example.com',
    routes: {
      '/users': type.route({
        get: { query: { page: type.withDefault(type.number, 1), keyword: type.optional(type.string) } },
        post: { query: { dryRun: type.optional(type.boolean) } },
        put: { query: { limit: type.withDefault(type.number, 10) } },
      }),
      '/posts': type.route({
        get: { query: { page: type.optional(type.number) } },
        delete: { query: { force: type.withDefault(type.boolean, false) } },
      }),
    },
  })

  test('直接呼び出しと get は get のデフォルト値を使う', () => {
    expect(paged['/users']()).toBe('https://api.example.com/users?page=1')
    expect(paged['/users'].get()).toBe('https://api.example.com/users?page=1')
    expect(paged['/users']({ q: { keyword: 'a' } })).toBe('https://api.example.com/users?keyword=a&page=1')
    expect(paged['/users']({ query: { page: 2 } })).toBe('https://api.example.com/users?page=2')
  })

  test('メソッドごとに自分のデフォルト値だけを使う', () => {
    expect(paged['/users'].post()).toBe('https://api.example.com/users')
    expect(paged['/users'].put()).toBe('https://api.example.com/users?limit=10')
    expect(paged['/posts']()).toBe('https://api.example.com/posts')
    expect(paged['/posts'].delete()).toBe('https://api.example.com/posts?force=false')
  })
})
```

- [ ] **Step 2: 失敗を確認する**

Run: `pnpm vitest run tests/define-routes.test.ts`
Expected: FAIL。`expected 'https://api.example.com/users' to be 'https://api.example.com/users?page=1'`。

- [ ] **Step 3: `MethodDef` を公開する**

`src/types.ts`:

```ts
export interface MethodDef {
```

- [ ] **Step 4: `collectQueryDefaults` を作る**

`src/utils/collect-query-defaults.ts`:

```ts
import type { Empty, MethodDef, QueryValue } from '../types'

type Query = Record<string, QueryValue>

/** The default values of a method's query definition, or undefined when it has none. */
export const collectQueryDefaults = (method: MethodDef | Empty | undefined): Query | undefined => {
  let defaults: Query | undefined
  // type.empty には query がないので undefined になる。'query' in で絞り込むより小さく書ける
  const query = (method as MethodDef | undefined)?.query
  for (const key in query) {
    const value = query[key].default
    if (value !== undefined) {
      defaults ??= {}
      defaults[key] = value
    }
  }
  return defaults
}
```

補足: `(defaults ??= {})[key] = value` は Biome の `noAssignInExpressions` に引っかかるので 2 行に分ける。

- [ ] **Step 5: `defineRoutes` を変更する**

`src/define-routes.ts` の import:

```ts
import { compileUrl } from './compile-url'
import type { Empty, Method, MethodDef, ParamValue, QueryValue, RouteDef, Routes, RoutesConfig } from './types'
import { collectQueryDefaults } from './utils/collect-query-defaults'
```

`type UrlFn = ...` の後に追加:

```ts
type RouteFn = UrlFn & { [M in Method]?: UrlFn }
type UrlBuilder = ReturnType<typeof compileUrl>

const createUrlFn =
  (url: UrlBuilder, queryDefaults: Query | undefined): RouteFn =>
  (args) =>
    url(args?.params ?? args?.p, args?.query ?? args?.q, args?.hash ?? args?.h, queryDefaults)
```

`defineRoutes` のループ内の次の 3 行:

```ts
    const fn: UrlFn & { [M in Method]?: UrlFn } = (a) => url(a?.params ?? a?.p, a?.query ?? a?.q, a?.hash ?? a?.h)
    if ('methods' in def) for (const method in def.methods) fn[method as Method] = fn
    else fn.get = fn
```

を置き換える:

```ts
    const methods: { readonly [M in Method]?: MethodDef | Empty } = 'methods' in def ? def.methods : { get: def }
    const fn = createUrlFn(url, collectQueryDefaults(methods.get))
    for (const method in methods) {
      fn[method as Method] = method === 'get' ? fn : createUrlFn(url, collectQueryDefaults(methods[method as Method]))
    }
```

補足: ルートを直接呼ぶ関数は GET の関数そのもの(デフォルトも GET のもの)。デフォルトのないメソッドも関数を分けるのは、共有するための分岐よりこの方が小さいため(試作で計測済み)。`- [ ] Task 5` のベンチで `defineRoutes` の速度を確認する。

- [ ] **Step 6: 通ることを確認する**

Run: `pnpm build && pnpm typecheck && pnpm test:coverage`
Expected: すべて PASS、4 項目とも 100%(`メソッドは定義した順に付く` などの既存テストも通る)。

- [ ] **Step 7: lint と knip**

Run: `pnpm lint && pnpm knip`
Expected: エラーなし。

- [ ] **Step 8: コミット**

```bash
git add src/utils/collect-query-defaults.ts src/types.ts src/define-routes.ts tests/define-routes.test.ts
git commit -m "feat: defineRoutes でメソッドごとのクエリのデフォルト値を使う

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 4: 返り値の型にデフォルト値を反映する

**Files:**
- Modify: `src/types.ts`(`type QuerySuffix<D, Q> = ...` の 1 行)
- Test: `tests/url-type.test.ts`, `tests/utilities.test-d.ts`

**Interfaces:**
- Consumes: Task 1 の `DefaultSchema`、`QueryDef`
- Produces: なし(内部の型のみ)

- [ ] **Step 1: 返り値の型と実行時の一致のテストを書く**

`tests/url-type.test.ts` の import を変更:

```ts
import { defineRoutes, type RouteQuery, type } from '../src'
```

末尾に追加:

```ts
describe('クエリのデフォルト値', () => {
  const defaults = defineRoutes({
    routes: {
      '/users': type.route({
        get: {
          query: {
            page: type.withDefault(type.number, 1),
            sort: type.withDefault(type.literal(['name', 'date']), 'name'),
            keyword: type.optional(type.string),
          },
        },
      }),
      '/tags': type.route({ get: { query: { tags: type.withDefault(type.array(type.string), ['a', 'b']) } } }),
    },
  })

  test('省略したデフォルト値のキーも常に付く', () => {
    check(defaults['/users'](), '/users?page=1&sort=name')
    expectTypeOf(defaults['/users']()).toEqualTypeOf<`/users?page=${number}&sort=${string}`>()
  })

  test('渡したキーとデフォルト値のキーをキー順に並べる', () => {
    check(defaults['/users']({ q: { keyword: 'x', page: 3 } }), '/users?keyword=x&page=3&sort=name')
    expectTypeOf(defaults['/users']({ q: { keyword: 'x' } })).toEqualTypeOf<
      `/users?keyword=${string}&page=${number}&sort=${string}`
    >()
  })

  test('undefined を渡したキーもデフォルト値になる', () => {
    check(defaults['/users']({ q: { page: undefined } }), '/users?page=1&sort=name')
    expectTypeOf(defaults['/users']({ q: { page: undefined } })).toEqualTypeOf<
      `/users?page=${number}&sort=${string}`
    >()
  })

  test('省略できるキーを持つ変数を渡しても、デフォルト値のキーは常に付く', () => {
    const query: RouteQuery<typeof defaults, '/users', 'get'> = { keyword: 'x' }
    check(defaults['/users']({ q: query }), '/users?keyword=x&page=1&sort=name')
    expectTypeOf(defaults['/users']({ q: query })).toEqualTypeOf<
      `/users?page=${number}&sort=${string}` | `/users?keyword=${string}&page=${number}&sort=${string}`
    >()
  })

  test('配列のデフォルト値と、空配列を渡したとき', () => {
    check(defaults['/tags'](), '/tags?tags=a&tags=b')
    check(defaults['/tags']({ q: { tags: [] } }), '/tags')
  })
})
```

- [ ] **Step 2: 型ユーティリティのテストを書く**

`tests/utilities.test-d.ts` の末尾に追加:

```ts
test('withDefault のキーは RouteQuery で省略でき、RouteUrl では常に付く', () => {
  const paged = defineRoutes({
    routes: { '/users': type.route({ get: { query: { page: type.withDefault(type.number, 1) } } }) },
  })
  expectTypeOf<RouteQuery<typeof paged, '/users', 'get'>>().toEqualTypeOf<{ page?: number | undefined }>()
  expectTypeOf<RouteUrl<typeof paged, '/users', 'get'>>().toEqualTypeOf<`/users?page=${number}`>()
})
```

- [ ] **Step 3: 失敗を確認する**

Run: `pnpm typecheck`
Expected: FAIL。`tests/url-type.test.ts` の `check(defaults['/users'](), '/users?page=1&sort=name')` で `'"/users?page=1&sort=name"' is not assignable to '"/users"'` など、返り値の型にデフォルトのキーがないことによるエラー。

- [ ] **Step 4: 実装する**

`src/types.ts` の次の 1 行:

```ts
type QuerySuffix<D, Q> = D extends { readonly query: QueryDef } ? QueryString<Q> : ''
```

を置き換える:

```ts
/** Keys of query definition Q that have a default value, mapped to the default's type. */
type QueryDefaults<Q> = {
  [K in keyof Q as Q[K] extends DefaultSchema ? K : never]: Q[K] extends DefaultSchema<unknown, infer V> ? V : never
}

/** The value a defaulted key takes: the default when the given value is missing or undefined. */
type DefaultedValue<V, Default> = [Exclude<V, undefined>] extends [never]
  ? Default
  : undefined extends V
    ? Exclude<V, undefined> | Default
    : V

/** The query that reaches the URL: Q with the defaults filled in. */
type QueryWithDefaults<Q, Defaults> = ([Q] extends [never] ? Record<never, never> : Q) extends infer Given
  ? Simplify<
      { [K in keyof Given as K extends keyof Defaults ? never : K]: Given[K] } & {
        [K in keyof Defaults]-?: DefaultedValue<K extends keyof Given ? Given[K] : undefined, Defaults[K]>
      }
    >
  : never

/** Definitions without defaults skip QueryWithDefaults, which keeps their type checking as before. */
type QuerySuffix<D, Q> = D extends { readonly query: infer QD extends QueryDef }
  ? QueryString<[Extract<QD[keyof QD], DefaultSchema>] extends [never] ? Q : QueryWithDefaults<Q, QueryDefaults<QD>>>
  : ''
```

補足:
- `Q` は呼び出しから推論したクエリで、引数を省略したときは `never`。そのときはデフォルトだけからクエリ文字列を作る。
- デフォルトでないキーは `as` 付きのマップ型で写すので、`?` などの修飾子が保たれる(`PresentKeys` が省略できるキーを正しく判定するため)。
- `{}` は Biome の `noBannedTypes` に引っかかるので `Record<never, never>` を使う。
- `Extract<...>` による分岐をなくすと、`withDefault` を使わない定義でも instantiation が約 20% 増える(試作で 307,816。上限 300,000 を超える)。

- [ ] **Step 5: 通ることを確認する**

Run: `pnpm build && pnpm typecheck && pnpm test:coverage`
Expected: すべて PASS、4 項目とも 100%。

- [ ] **Step 6: 型の負荷を確認する**

Run: `pnpm check:type-perf`
Expected: `type-perf OK (256,xxx instantiations, ...)`(300,000 未満で、Task 0 の値から ±1% 程度)。

- [ ] **Step 7: lint**

Run: `pnpm lint`
Expected: エラーなし。

- [ ] **Step 8: コミット**

```bash
git add src/types.ts tests/url-type.test.ts tests/utilities.test-d.ts
git commit -m "feat: 返り値の型にクエリのデフォルト値を反映する

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 5: サイズ上限・tree shaking・ベンチ

**Files:**
- Modify: `scripts/size.ts:16`
- Modify: `AGENTS.md:61`
- Modify: `bench/size/ruroute-usage.ts`
- Modify: `scripts/check-treeshake.ts:9`
- Modify: `bench/internals.bench.ts`

**Interfaces:**
- Consumes: Task 1〜4 の実装
- Produces: なし

- [ ] **Step 1: 使用例に withDefault を足す**

`bench/size/ruroute-usage.ts` の `/users` の `get` を変更:

```ts
      get: { query: { page: type.optional(type.number), limit: type.withDefault(type.number, 20) } },
```

- [ ] **Step 2: 上限を超えることを確認する**

Run: `pnpm size`
Expected: FAIL。`size failed: ruroute (usage) が 1692 B minified (上限 1500 B 未満)`(1,692 B 前後)。

- [ ] **Step 3: 上限を 1,700 B にする**

`scripts/size.ts`:

```ts
const MAX_MINIFIED_BYTES = 1700
```

`AGENTS.md` の該当行:

```markdown
- 必須: Minifyしたバンドルサイズは 1.7KB(1,700 B)未満にしてください。`pnpm size` の `ruroute (usage)` の minified で判定します(超えると失敗します)。`ruroute (all exports)` は参考値です。
```

- [ ] **Step 4: サイズを確認する**

Run: `pnpm size`
Expected: `size OK (ruroute (usage): 1692 B minified, 上限 1700 B 未満)`。1,700 B 以上なら、Task 2・3 のコードが計画より大きくなっていないか確認する(上限は上げない)。

- [ ] **Step 5: tree shaking の検査対象に足す**

`scripts/check-treeshake.ts`:

```ts
const UNUSED_EXPORTS = ['boolean', 'literal', 'union', 'custom', 'array', 'optional', 'withDefault']
```

Run: `pnpm check:treeshake`
Expected: `tree-shaking OK (...)`。

- [ ] **Step 6: デフォルト値のベンチを足す**

`bench/internals.bench.ts` の `routes` の定義(`'/search': route({...})` の後)に追加:

```ts
    '/paged': route({
      get: {
        query: {
          page: type.withDefault(number, 1),
          limit: type.withDefault(number, 20),
          keyword: optionalString,
        },
      },
    }),
```

`test('クエリの形', ...)` の後に追加:

```ts
test('クエリのデフォルト値', async ({ bench }) => {
  const paged = routes['/paged']
  await bench.compare(
    bench('すべてデフォルト値', () => {
      paged()
    }),
    bench('1 キーを渡す', () => {
      paged({ q: { keyword: 'v0' } })
    }),
    bench('デフォルト値を上書き', () => {
      paged({ q: { page: 2, limit: 50 } })
    }),
  )
})
```

- [ ] **Step 7: ベンチを比較する**

Run: `pnpm bench 2>&1 | tee node_modules/.cache/bench-after.txt`

Task 0 の `node_modules/.cache/bench-before.txt` と、既存のケースを比べる。特に「クエリの形」(クエリなし / 空のクエリ / 1 キー / 10 キー)と「定義だけ」「defineRoutes だけ」。
Expected: 既存のケースの差が計測誤差(0.97〜1.03x)に収まる。外れたら、同じコマンドを 2 回ずつ交互に実行して再確認し、それでも退行していれば結果を報告して止まる。

- [ ] **Step 8: 全体の検査**

Run: `pnpm build && pnpm typecheck && pnpm lint && pnpm test:coverage && pnpm knip && pnpm check:type-perf`
Expected: すべて成功、カバレッジ 100%。

- [ ] **Step 9: コミット**

```bash
git add scripts/size.ts AGENTS.md bench/size/ruroute-usage.ts scripts/check-treeshake.ts bench/internals.bench.ts
git commit -m "chore: サイズ上限を 1,700 B にし、withDefault の計測を追加する

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 6: ドキュメントと changeset

**Files:**
- Modify: `README.md`, `README.ja.md`
- Create: `.changeset/query-default-values.md`

- [ ] **Step 1: README.md の Query Parameters を更新する**

箇条書きの `- Keys wrapped in \`type.optional(...)\` can be omitted when calling` の次の行に追加:

```markdown
- Keys wrapped in `type.withDefault(T, value)` can also be omitted. When omitted or `undefined`, `value` is used
```

同じ節のコードブロックの後(`> [!TIP]` の前)に追加:

````markdown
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
````

- [ ] **Step 2: README.md の Schema Types を更新する**

表の `type.optional(T)` の行の後に追加:

```markdown
| `type.withDefault(T, value)` | `T \| undefined` (the key can be omitted, and `value` is used) | – | ✅ | – |
```

表の後の箇条書き `- Values are not validated at runtime. ...` を置き換える:

```markdown
- `type.withDefault` cannot be combined with `type.optional`, since the key can already be omitted. `value` must match `T`
- Values are not validated at runtime. `type.*` are markers for types only, and at runtime they are all the same empty object, except `type.withDefault`, which holds its default value
```

- [ ] **Step 3: README.ja.md の Query Parameters を更新する**

箇条書きの `- \`type.optional(...)\` で包んだキーは、呼び出し時に省略できる` の次の行に追加:

```markdown
- `type.withDefault(T, value)` で包んだキーも省略できる。省略したときと `undefined` のときは `value` になる
```

同じ節のコードブロックの後(`> [!TIP]` の前)に、Step 1 と同じコードブロックを追加する(コメントも同じ)。

- [ ] **Step 4: README.ja.md の Schema Types を更新する**

表の `type.optional(T)` の行の後に追加:

```markdown
| `type.withDefault(T, value)` | `T \| undefined`(キーを省略でき、省略時は `value`) | – | ✅ | – |
```

表の後の箇条書き `- 実行時に値は検証しない。...` を置き換える:

```markdown
- `type.withDefault` はそれだけでキーを省略できるので、`type.optional` とは組み合わせない。`value` は `T` に合う値にする
- 実行時に値は検証しない。`type.*` は型のための目印で、実行時はすべて同じ空オブジェクトになる。ただし `type.withDefault` はデフォルト値を持つ
```

- [ ] **Step 5: changeset を作る**

`.changeset/query-default-values.md`:

```markdown
---
'ruroute': minor
---

- Added `type.withDefault(schema, value)` for query parameters. The key can be omitted, and `value` is used when it is omitted or `undefined`. The return type always includes the key.
```

- [ ] **Step 6: 書式の確認**

Run: `pnpm lint`
Expected: エラーなし(README の表やコードブロックを壊していないこと)。

- [ ] **Step 7: コミット**

```bash
git add README.md README.ja.md .changeset/query-default-values.md
git commit -m "docs: type.withDefault を README と changeset に追記する

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```
