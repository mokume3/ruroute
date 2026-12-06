# 可変長パスパラメータ 実装計画

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** `[...slug]` / `[[...slug]]` を routopia 1.2.4 と同等の挙動で、型安全に使えるようにする。

**Architecture:** 実行時は `compileUrl` の分割用正規表現を広げ、組み立てループで値が配列なら要素ごとに `'/' + エンコード値` を足す(方式 1)。`[...]` と `[[...]]` は実行時には同じ処理で、違いは型(必須か省略可か)だけ。型はパス解析・定義の検証・呼び出し引数・返り値の型に分岐を足す。

**Tech Stack:** TypeScript 7.1 / tsdown / vitest(`expectTypeOf`・`@ts-expect-error`)/ biome

**Spec:** `docs/superpowers/specs/2026-12-06-variadic-path-params-design.md`

## Global Constraints

- `ruroute (usage)` minified `< 1,500 B`(`pnpm size`。現在 1,254 B)。
- AGENTS.md: インターフェース優先・アロー関数・シングルクォート・説明的な変数名・`as` は必要最小限・不要なコメントを書かない・ホットパスは `for` ループ(`map`/`join`/スプレッド禁止)・正規表現はモジュールスコープ。
- TDD(Red → Green → Refactor)。`pnpm test:coverage` で Statements / Branches / Functions / Lines すべて 100%。
- テストの前に `pnpm build`。コミット前に `pnpm typecheck` / `pnpm lint` / `pnpm test` / `pnpm test:coverage`。
- 実行時の値の検証はしない(例外を投げない)。`mock` / `:slug+` 形式は作らない。URL 全体の `//` 圧縮や末尾 `/` 除去はしない。
- 省略できる通常パラメータ(`[id?]`)は引き続き未対応(キー内 `?` は既に型エラー)。

## Review Focus

1. **baseUrl 末尾 `/` + 空の可変長**: `baseUrl: 'https://x.com/'`、キー `'/[[...s]]'`、空配列 → 実行時は `https://x.com`。型の `JoinBase` は置換後のパスで `/` 判定しているため `https://x.com/` と食い違う。判定はキー(置換前)で行う(Task 3 にテストあり)。
2. **baseUrl なしで全体が空**: キー `'/[[...s]]'`、省略 → `'/'`(実行時は Task 1、型は Task 3)。
3. **query / hash 付きで可変長が空**: `/docs/[[...s]]` に `q: { a: 1 }` → `/docs?a=1`(Task 1)。
4. **通常パラメータに配列を渡す / 可変長に配列以外**: どちらも型エラー(Task 2)。実行時は検証しない。
5. **同じキーに通常と可変長が混在・可変長が複数**: `/a/[id]/[...rest]`、`/a/[...x]/b/[[...y]]` が正しく置換・型付けされる(Task 1・2・3)。

---

### Task 1: 実行時の可変長パラメータ

**Files:**
- Modify: `src/compile-url.ts`(`PARAM`、`UrlBuilder`、組み立てループ、戻り値)
- Modify: `src/define-routes.ts`(`Params` の値型を `ParamValue | readonly ParamValue[]` に)
- Test: `tests/compile-url.test.ts`

**Interfaces:**
- Produces: `compileUrl(baseUrl: string | undefined, path: string): UrlBuilder`。`UrlBuilder` の `params` は `Record<string, ParamValue | readonly ParamValue[]>`。

- [ ] **Step 1: 失敗するテストを書く**(`describe('compileUrl: 可変長パラメータ')` を追加)

```ts
test('[[...x]] は要素ごとにエンコードして / でつなぎ、空・省略なら直前の / ごと消す', () => {
  const docs = compileUrl(undefined, '/docs/[[...slug]]')
  expect(docs({ slug: ['a', 'b c'] })).toBe('/docs/a/b%20c')
  expect(docs({ slug: [] })).toBe('/docs')
  expect(docs({})).toBe('/docs')
  expect(docs()).toBe('/docs')
})
test('[...x] も同じ処理で、空配列なら直前の / ごと消す', () => {
  const files = compileUrl(undefined, '/files/[...path]')
  expect(files({ path: ['a/b', 1] })).toBe('/files/a%2Fb/1')
  expect(files({ path: [] })).toBe('/files')
})
test('途中の可変長・通常パラメータとの混在・複数', () => {
  expect(compileUrl(undefined, '/b/[[...p]]/edit')({ p: [] })).toBe('/b/edit')
  expect(compileUrl(undefined, '/b/[[...p]]/edit')({ p: ['x'] })).toBe('/b/x/edit')
  expect(compileUrl(undefined, '/a/[id]/[...rest]')({ id: 1, rest: ['x', 'y'] })).toBe('/a/1/x/y')
  expect(compileUrl(undefined, '/a/[...x]/b/[[...y]]')({ x: ['1'], y: [] })).toBe('/a/1/b')
})
test('全体が空なら / を返し、query と hash はその後ろに付ける', () => {
  expect(compileUrl(undefined, '/[[...s]]')()).toBe('/')
  expect(compileUrl(undefined, '/[[...s]]')({ s: [] }, { a: 1 }, 'h')).toBe('/?a=1#h')
  expect(compileUrl(undefined, '/docs/[[...s]]')({}, { a: 1 })).toBe('/docs?a=1')
})
test('baseUrl と可変長', () => {
  expect(compileUrl('https://x.com/', '/[[...s]]')({ s: [] })).toBe('https://x.com')
  expect(compileUrl('https://x.com', '/docs/[[...s]]')({ s: ['a'] })).toBe('https://x.com/docs/a')
})
```

- [ ] **Step 2: 失敗を確認** — `pnpm build && pnpm vitest run tests/compile-url.test.ts` → 上のテストが FAIL(`/docs/x]` や `/docs/undefined` など)。

- [ ] **Step 3: 実装**
  - `PARAM` を捕捉グループ 2 つの正規表現 `/\/\[\[?\.\.\.([^\]]+)\]\]?|\[([^\]]+)\]/` にする。`/[...x]` と `/[[...x]]` は直前の `/` ごと切り出して名前を 1 つ目のグループに、`[id]` は従来どおり切り出して名前を 2 つ目のグループに捕捉する。可変長かどうかは分割時に確定する(値だけで判定すると、省略された `[[...x]]` と通常パラメータの `undefined` を区別できないため)。
  - `split` 後の `parts` は(静的, 可変長名, 通常名, 静的, …, 静的)で、可変長名と通常名はどちらか一方だけが入る(もう一方は `undefined`)。
  - ループ: 1 パラメータあたり `parts` の 3 要素(可変長名・通常名・直後の静的部分)を読んで進む。可変長名があれば、値が `Array.isArray` で要素があるときだけ `for` ループで要素ごとに `url += '/' + encodeComponent(item)`。そうでなければ通常名の値を従来どおり出力する。
  - 戻り値: 組み立てた path 部分が空文字なら `'/'` にしてから query と hash を連結する(動的ルートの組み立て関数だけでよい)。
  - 既存テスト(`/x/[]`、`/x/[a`、`/[a][b]`、`http://[::1]:8080`)が通り続けること。

- [ ] **Step 4: 通ることを確認** — `pnpm build && pnpm vitest run tests/compile-url.test.ts` → PASS。`pnpm size` → `size OK`(目安 +40〜60 B)。

- [ ] **Step 5: コミット** — `feat: 実行時に可変長パスパラメータを展開する`

---

### Task 2: 定義の検証と呼び出し引数の型

**Files:**
- Modify: `src/types.ts`(パス解析・`ParamsDef`・`ExpectedParams`・`ValidateRoutes`・`ParamsPart`/`MethodArgs`/`MethodFn`)
- Test: `tests/validate.test-d.ts`、`tests/define-routes.test-d.ts`、`tests/utilities.test-d.ts`

**Interfaces:**
- Consumes: Task 1 の実行時挙動。
- Produces(`src/types.ts` 内の非公開型。名前はこのとおりにする):
  - `PathParams<P>`: 全パラメータ名のユニオン(`...` と括弧を除いた名前)。`'/a/[id]/[[...rest]]'` → `'id' | 'rest'`。
  - `VariadicParams<P>`: `[...x]` と `[[...x]]` の名前。`OptionalParams<P>`: `[[...x]]` の名前。
  - `HasMisplacedVariadic<P>`: `/` の直後にない可変長があれば `true`。
  - `VariadicKeyError = '可変長パラメータは / の直後に置いてください'`。
  - `ParamsDef = Record<string, Schema<ParamValue | readonly ParamValue[] | undefined>>`。
  - `MethodArgs<D, P, Q, H>` / `ParamsPart<D, P>`: キーの省略可否を知るためにパス `P` を受け取る。

パス解析の方針: `P extends `${infer Before}[${infer Inner}]${infer Rest}`` で最初の `[` から区切り、`Inner` が `[...${N}`(このとき `Rest` の先頭の `]` を捨てる)なら省略可能な可変長、`...${N}` なら可変長、それ以外は通常の名前とする。可変長は `Before` が `/` で終わることを条件にする。

- [ ] **Step 1: 失敗するテストを書く**

`tests/validate.test-d.ts` に追加:

```ts
test('可変長パラメータの定義', () => {
  defineRoutes({
    routes: {
      '/docs/[[...slug]]': type.route({ get: { params: { slug: type.array(type.string) } } }),
      '/opt/[[...slug]]': type.route({ get: { params: { slug: type.optional(type.array(type.string)) } } }),
      '/files/[...path]': type.route({ get: { params: { path: type.array(type.union([type.string, type.number])) } } }),
      '/a/[id]/[...rest]': type.route({ get: { params: { id: type.number, rest: type.array(type.string) } } }),
    },
  })
  // @ts-expect-error 可変長に配列でないスキーマ
  defineRoutes({ routes: { '/f/[...p]': type.route({ get: { params: { p: type.string } } }) } })
  // @ts-expect-error 通常パラメータに配列のスキーマ
  defineRoutes({ routes: { '/u/[id]': type.route({ get: { params: { id: type.array(type.string) } } }) } })
  // @ts-expect-error [...x] は必須なので optional は不可
  defineRoutes({ routes: { '/f/[...p]': type.route({ get: { params: { p: type.optional(type.array(type.string)) } } }) } })
  // @ts-expect-error 名前は ... を除いたもの
  defineRoutes({ routes: { '/f/[...p]': type.route({ get: { params: { '...p': type.array(type.string) } } }) } })
  // @ts-expect-error / の直後にない可変長
  defineRoutes({ routes: { '/a-[...p]': type.route({ get: { params: { p: type.array(type.string) } } }) } })
})
```

さらに `ValidRoutes<{ '/a-[...p]': … }>['/a-[...p]']` が `VariadicKeyError` の文字列型になることを `expectTypeOf` で確かめる(既存の `QueryInKeyRoute` と同じ書き方)。

`tests/define-routes.test-d.ts` に追加(引数の型):

```ts
const variadic = defineRoutes({
  routes: {
    '/docs/[[...slug]]': type.route({ get: { params: { slug: type.array(type.string) } } }),
    '/files/[...path]': type.route({ get: { params: { path: type.array(type.union([type.string, type.number])) } } }),
  },
})
variadic['/docs/[[...slug]]']()                       // params ごと省略できる
variadic['/docs/[[...slug]]']({ p: {} })
variadic['/docs/[[...slug]]']({ p: { slug: ['a'] } })
variadic['/files/[...path]']({ p: { path: [] } })     // 空配列は許す(設計 A)
variadic['/files/[...path]']({ p: { path: ['a', 1] } })
// @ts-expect-error [...path] は必須
variadic['/files/[...path]']({ p: {} })
// @ts-expect-error 配列でない値
variadic['/files/[...path]']({ p: { path: 'a' } })
```

`tests/utilities.test-d.ts` に、`RouteParams<typeof variadic, '/docs/[[...slug]]', 'get'>` が `{ slug?: readonly string[] }` になることを追加。

- [ ] **Step 2: 失敗を確認** — `pnpm typecheck` → 上の行で型エラー(または `@ts-expect-error` の未使用エラー)。

- [ ] **Step 3: 実装** — Interfaces の型を追加し、`ExpectedParams<P>` を「可変長キーは `Schema<readonly ParamValue[]>`(`OptionalParams` に含まれるキーだけ `| undefined` も可)、通常キーは `Schema<ParamValue>`」にする。`ValidateRoutes` は `?` の判定の次に `HasMisplacedVariadic` を見て `VariadicKeyError` を返す。`ParamsPart<D, P>` は `OptionalParams<P>` のキーを省略可能にし、キーがすべて省略可能なら `Alias` の `Required` を `false` にする。`MethodFn` 内の `MethodArgs` / `HasRequiredKey<MethodArgs<…>>` に `P` を渡す。

- [ ] **Step 4: 通ることを確認** — `pnpm typecheck` → エラーなし。`pnpm build && pnpm test` → PASS。

- [ ] **Step 5: コミット** — `feat: 可変長パスパラメータの定義と引数を型で検証する`

---

### Task 3: 返り値の URL の型と routopia 互換テスト

**Files:**
- Modify: `src/types.ts`(`ReplacePathParams`、`JoinBase`、`UrlResult`)
- Test: `tests/url-type.test.ts`、`tests/compat/routopia.test.ts`

**Interfaces:**
- Consumes: Task 2 のパス解析(`Inner` の分類)。
- Produces: `ReplacePathParams<P, D, Prefix>` は可変長の部分を、直前の `/` を除いたうえで `'' | `/${string}`` に置き換える(PR #14 のレビュー対応で、直前が `://` の 2 つ目の `/` なら空でも残す)。`JoinBase<B, Key>` は baseUrl 末尾の `/` を除くかどうかを**置換前のキー** `Key` で判定した接頭辞を返し(実行時と同じ)、`ReplacePathParams` に `Prefix` として渡す。`UrlResult` は path 部分が `''` なら `'/'` にする。

- [ ] **Step 1: 失敗するテストを書く**

`tests/url-type.test.ts`(既存の `check(url, expected)` を使い、実行時の値と型の両方を確かめる):

```ts
describe('可変長パラメータ', () => {
  const variadicRoutes = defineRoutes({
    baseUrl: 'https://x.com/',
    routes: {
      '/[[...s]]': type.route({ get: { params: { s: type.array(type.string) } } }),
      '/docs/[[...slug]]': type.route({ get: { params: { slug: type.array(type.string) }, query: { a: type.optional(type.number) } } }),
      '/files/[...path]/edit': type.route({ get: { params: { path: type.array(type.string) } } }),
    },
  })
  test('空・省略・要素あり', () => {
    check(variadicRoutes['/[[...s]]']({ p: { s: [] } }), 'https://x.com')
    check(variadicRoutes['/docs/[[...slug]]'](), 'https://x.com/docs')
    check(variadicRoutes['/docs/[[...slug]]']({ p: { slug: ['a', 'b'] }, q: { a: 1 } }), 'https://x.com/docs/a/b?a=1')
    check(variadicRoutes['/files/[...path]/edit']({ p: { path: [] } }), 'https://x.com/files/edit')
    check(variadicRoutes['/files/[...path]/edit']({ p: { path: ['x'] } }), 'https://x.com/files/x/edit')
  })
  test('baseUrl なしで全体が空なら /', () => {
    const rootOnly = defineRoutes({ routes: { '/[[...s]]': type.route({ get: { params: { s: type.array(type.string) } } }) } })
    check(rootOnly['/[[...s]]'](), '/')
  })
})
```

加えて `expectTypeOf(variadicRoutes['/docs/[[...slug]]']()).toEqualTypeOf<'https://x.com/docs' | `https://x.com/docs/${string}`>()` を確かめる。

`tests/compat/routopia.test.ts` に `describe('routes: 可変長パラメータ')` を追加し、設計書の挙動表の 6 行(`/docs/a/b%20c`、`/docs`×2、`/files/a%2Fb/1`、`/files`、`/b/edit`、`/b/x/edit`)を ruroute で再現する。コメントは既存の慣習どおり、routopia 側で対応する箇所を書く。

- [ ] **Step 2: 失敗を確認** — `pnpm typecheck`(`check` の第 2 引数が型に合わない)と `pnpm build && pnpm vitest run tests/url-type.test.ts tests/compat` → FAIL。

- [ ] **Step 3: 実装** — Produces のとおりに `ReplacePathParams` / `JoinBase` / `UrlResult` を変える。可変長の分類は Task 2 で作った解析を使い回し、同じ判定を二重に書かない。

- [ ] **Step 4: 通ることを確認** — `pnpm typecheck` → エラーなし。`pnpm build && pnpm test` → PASS。`pnpm measure:type-perf` → 400 ルート・10 キーの全呼び出しが現状(0.509s / 2,138k inst)から大きく悪化していないこと(数値を PR 本文に記録)。

- [ ] **Step 5: コミット** — `feat: 可変長パスパラメータの返り値の型を推論する`

---

### Task 4: ドキュメント・changeset・計測

**Files:**
- Modify: `README.md`、`README.ja.md`
- Modify: `.changeset/lazy-query-and-route-method-utils.md`
- Modify: `bench/url.bench.ts`
- Modify: `docs/proposals/optimization-and-features-v0.7.md`(F9 の状態)

- [ ] **Step 1: README(英・日)を更新**
  - 「Path Parameters」節に `[...slug]` / `[[...slug]]` の例を追加する(定義は `type.array(...)`、出力例は設計書の表から)。
  - 「URL Encoding」表の params 行に、可変長は要素ごとにエンコードして `/` でつなぎ、空なら直前の `/` ごと消えることを追記する。
  - 「Unsupported」から可変長の記述を外し、「省略できるパスパラメータ(`[id?]`)」だけを残す。
- [ ] **Step 2: changeset に追記**(英語、既存の箇条書きに続ける): 可変長パスパラメータへの対応と、「`[...slug]` は以前は `...slug` という名前の通常パラメータとして扱われていた(破壊的変更)」という注記。
- [ ] **Step 3: ベンチに可変長ケースを追加** — `bench/url.bench.ts` に `test('可変長パラメータ', …)`(ruroute と routopia、値は `['guides', 'getting-started']`)を既存ケースと同じ形で足す。
- [ ] **Step 4: 計測** — `pnpm size`(`size OK` と usage の B 数)と `pnpm bench`(既存ケースが 0.97x 未満に落ちていないこと。落ちていれば交互 9 ラウンドの中央値で再確認)。結果を F9 の項に追記し、状態を「実装済み」にする。
- [ ] **Step 5: 全チェック** — `pnpm build && pnpm typecheck && pnpm lint && pnpm test && pnpm test:coverage` → すべて成功、カバレッジ 100%。`pnpm knip` で未使用の型・コードがないこと。
- [ ] **Step 6: コミット** — `docs: 可変長パスパラメータの README・changeset・計測結果を追加する`
