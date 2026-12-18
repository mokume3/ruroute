# クエリのデフォルト値(`type.withDefault`)設計

## 目的

ルート定義でクエリパラメータにデフォルト値を設定できるようにする。呼び出し時にキーを省略する(または `undefined` を渡す)と、定義したデフォルト値が URL に付く。API の `per_page=100` のように、毎回同じ値を渡すクエリを定義側にまとめられるようにする。

## ゴール

- 新しいマーカー `type.withDefault(schema, value)` を追加する。
- `withDefault` を付けたクエリのキーは呼び出し時に省略できる(`type.optional` と同じく `undefined` も受け付ける)。
- 省略または `undefined` のときはデフォルト値を、それ以外は渡した値を URL に付ける。
- 返り値の型では、デフォルトを持つキーは常に付くキーとして扱う。

```ts
const routes = defineRoutes({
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
  },
})

routes['/users']()
// 型: `/users?page=${number}&sort=${string}`
// 実行時: '/users?page=1&sort=name'
routes['/users']({ q: { page: 3 } })
// 実行時: '/users?page=3&sort=name'
routes['/users']({ q: { page: undefined, keyword: 'a' } })
// 実行時: '/users?keyword=a&page=1&sort=name'
```

| 定義 | 呼び出し | 結果 |
|---|---|---|
| `withDefault(type.number, 1)` | 省略 / `undefined` | `page=1` |
| `withDefault(type.number, 1)` | `3` | `page=3` |
| `withDefault(type.array(type.string), ['a', 'b'])` | 省略 | `tags=a&tags=b` |
| `withDefault(type.array(type.string), ['a'])` | `[]` | キーなし(既存の空配列の規則) |
| `withDefault(type.array(type.string), [])` | 省略 | キーなし |

## 非ゴール・アンチゴール

- params(パスパラメータ)と hash のデフォルト値は対象外。使うと型エラーにする。
- 「デフォルトと同じ値なら URL から省く」という正規化はしない。
- 関数によるデフォルト値(Valibot の `() => value`)は受け付けない。固定値のみ。
- 実行時の値の検証はしない(ruroute の方針のまま)。
- アンチゴール: `ruroute (usage)` が 1,850 B 以上になる。`withDefault` を使わないルートの速度が計測誤差(0.97〜1.03x)を超えて落ちる。`withDefault` を使わない利用者のバンドルに `withDefault` が残る。

## 制約

- `ruroute (usage)` は現在 1,439 B。上限を 1,500 B から 1,850 B に引き上げる(ユーザー承認済み。当初 1,700 B としたが、`withDefault` を使わないルートの速度を変更前に戻すために 1,850 B にした)。`scripts/size.ts` の `MAX_MINIFIED_BYTES` と AGENTS.md の記述を更新する。
- AGENTS.md のホットパス規約を守る。呼び出しごとの処理で spread・`Object.keys` などを使わず、`for...in` と `for` ループで書く。
- TDD、カバレッジ 100%。

## 検討した方式

1. **`type.withDefault(schema, value)`(採用)**: 専用のマーカーを追加する。使わなければ tree shaking で消え、`optional` のシグネチャも変わらない。
2. `type.optional(schema, value)`(Valibot 風): API は増えないが、`optional` の実装と型が分岐する。使わない利用者のバンドルからもデフォルト値の分岐を消せない。
3. `type.number.default(1)`(Zod 風のメソッドチェーン): 検証の結果、メソッド呼び出しは副作用なしと宣言できず、使われていないルート定義の中の `.default(...)` が tree shaking で消えなかった。そのため `scripts/check-treeshake.ts` の「使わないルート定義は消える」が守れない。既存の関数で包む書き方とも揃わない。

ユーザーが 1 を選択。

## 決まったこと

- **API**: `type.withDefault(inner, value)`。`inner` は `undefined` を含まないスキーマ(`Schema<Scalar | readonly Scalar[]>`)、`value` は `Infer<inner>` に代入できる値。
- **`type.optional` との併用は型エラー**: `withDefault(optional(x), v)` も `optional(withDefault(x, v))` も、引数の制約(`undefined` を含まないこと)によって型エラーになる。`withDefault` だけでキーを省略できるので、併用は不要。
- **使える場所はクエリのみ**: params と hash に置くと型エラー。
- **`undefined` を渡した場合**: 省略と同じく、デフォルト値になる。
- **ソート**: デフォルト値を補ったキーも、既存と同じくキー順に並ぶ(`URLSearchParams.sort()`)。

## 設計者の判断(Claude の判断。レビューで指摘可)

### 型

```ts
// types.ts
/** A marker returned by type.withDefault. The key can be omitted, and then D is used. */
export interface DefaultSchema<T = unknown, D extends T = T> extends Schema<T | undefined> {
  readonly default: D
}

// type.ts
/** A query value that falls back to the given value when omitted or undefined. */
/* @__NO_SIDE_EFFECTS__ */
export const withDefault = <S extends Schema<Scalar | readonly Scalar[]>, const D extends Infer<S>>(
  _inner: S,
  value: D,
): DefaultSchema<Infer<S>, D> => ({ default: value }) as DefaultSchema<Infer<S>, D>
```

- 実行時の値 `{ default: value }` と型を同じ形にする。`as` は、型だけに存在するシンボル `[OUTPUT]` を満たすために必要(既存の `SCHEMA` と同じ理由)。
- `DefaultSchema` は `Schema` と同様に `index.ts` から型として公開する。
- **呼び出し引数**: `Infer<DefaultSchema<T, D>>` は `T | undefined` になるので、既存の `QueryArgs` のままでキーを省略できる。`RouteQuery` の結果も `{ page?: number | undefined }` になる。
- **params での拒否**: 通常のパラメータは、`Schema<ParamValue>` に `T | undefined` を代入できないので既に型エラーになる。`[[...x]]` の `Schema<readonly ParamValue[] | undefined>` には代入できてしまうため、`ParamsDef` の側を `Schema<...> & { readonly default?: never }` にして拒否する(`ValidateMethod` で拒否するより instantiation が少ない)。
- **hash での拒否**: `HashDef` には代入できてしまうため、params と同じく `{ readonly default?: never }` との交差型にして拒否する。
- **返り値の型**: `QuerySuffix<D, Q>` で、呼び出し時の `Q` に定義側のデフォルトを重ねてから `QueryString` に渡す。
  - デフォルトを持つキー `K` の値の型は、次のとおりにする。
    - `Q` にない、または `Q[K]` が `undefined` のとき: `D`
    - `Q[K]` が `undefined` を含みうるとき(`number | undefined` など): `Exclude<Q[K], undefined> | D`
    - それ以外: `Q[K]`
  - 重ねた結果、`K` は常に付くキー(`PresentKeys`)になる。空配列の扱いは既存の `PresentKeys` / `AbsentKeys` の規則に従う。
  - 引数を省略した呼び出し(`Q = never`)では、デフォルトだけからクエリ文字列を作る。
  - デフォルトを持たない定義では、既存の型の計算をそのまま通す(型チェックの負荷を増やさないため)。
  - 値の表記は既存の `QueryValueString` に従う(数値は `${number}`、文字列は `${string}`)。デフォルト値のリテラルを URL の型に埋め込むことはしない。

### 実行時

- **`defineRoutes`(初期化時)**: メソッドごとにクエリ定義を走査し(`collectQueryDefaults`)、`schema.default !== undefined` のキーだけを集めたデフォルトのオブジェクトを作る。
  - デフォルトのないメソッドには、変更前と同じ形の関数を割り当てる。デフォルトを持つメソッドだけ、呼び出しごとにクエリへデフォルトを重ねる関数にする。
  - `type.empty` のルートは走査せず、変更前と同じく `fn.get = fn` にする。
  - ルートを直接呼んだとき(`routes[path]()`)は GET のデフォルトを使う。
  - `type.withDefault(x, undefined)` は型で禁止されている(`D extends Infer<S>` に `undefined` は含まれない)ので、`default !== undefined` で判定してよい。
- **`applyQueryDefaults(query, defaults)`(呼び出しごと、デフォルトを持つメソッドのみ)**: `Object.create(defaults)` に、渡されたクエリのうち `undefined` でない値だけを書き込んで返す。`stringifyQuery` の `for...in` は継承したキーも回すので、デフォルトを複製せずに済む。
- **`compileUrl` / `stringifyQuery`**: 変更しない。
- **経緯**: 当初は URL ビルダーの第 4 引数でデフォルトを渡し、`stringifyQuery` で補う形にしたが、`withDefault` を使わないルートでも速度が 0.87〜0.95x に落ちた。ユーザー判断でサイズ上限を 1,850 B に上げ、上の形にした(1,807 B。速度は 0.95〜1.04x で、定義時の走査の分だけ `defineRoutes(type.route)` が数 % 遅い)。

### テストと計測

- 実行時: `tests/type.test.ts`(`withDefault` の返り値)、`tests/apply-query-defaults.test.ts`(デフォルトの補完、上書き、`undefined`、配列、ソート、デフォルトを書き換えないこと)、`tests/define-routes.test.ts`(メソッドごとに別のデフォルト、ルート直接呼び出しは GET のデフォルト、shorthand の `q`)。
- 型: `tests/type.test-d.ts`(`withDefault` の制約、`optional` との併用エラー)、`tests/type.test-d.ts`(params / hash で型エラー)、`tests/url-type.test.ts`(返り値の型と実行時の一致)、`tests/utilities.test-d.ts`(`RouteQuery` / `RouteUrl`)、`tests/jsdoc.test.ts`(必要なら)。
- サイズ: `bench/size/ruroute-usage.ts` に `withDefault` を 1 か所足したうえで、`pnpm size` が 1,850 B 未満になることを確認する。
- tree shaking: `scripts/check-treeshake.ts` の `UNUSED_EXPORTS` に `withDefault` を追加する。
- 速度: `pnpm bench` で `withDefault` を使わない既存ケースに退行がないことを確認する。デフォルトありのケースも足す。
- 型の負荷: `pnpm measure:type-perf` で悪化がないことを確認する。

### ドキュメント

- README(英・日)の Query Parameters の節に `withDefault` を追記し、Schema Types の表に行を足す(params / hash は –)。
- 「`type.*` は実行時にはすべて同じ空オブジェクト」という記述を、`withDefault` だけは値を持つことが分かるように直す。
- changeset(minor)を追加する。

## 実装者に任せること

- 型と実行時のコードの具体的な書き方(上の例より小さく書けるならそちらを優先)。
- 1,850 B に収めるための実行時コードの細部(デフォルトの持たせ方、関数を分ける方法)。
- テストの細かい配置。
