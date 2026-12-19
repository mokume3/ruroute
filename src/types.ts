declare const OUTPUT: unique symbol

/** A value allowed in path parameters and hashes. */
export type ParamValue = string | number
/** A scalar value allowed in query parameters. */
export type Scalar = string | number | boolean
/** A value allowed in query parameters. */
type QueryValue = Scalar | readonly Scalar[] | undefined
/** A query object passed at call time or collected as defaults. */
export interface Query {
  [key: string]: QueryValue
}
/** Path parameters passed at call time. */
export interface Params {
  [name: string]: ParamValue | readonly ParamValue[]
}

/** A marker returned by type.*. T is a phantom type with no runtime representation. */
export interface Schema<T = unknown> {
  readonly [OUTPUT]: T
}

/** Extracts the TypeScript type from a Schema. */
export type Infer<S> = S extends Schema<infer T> ? T : never

/** The marker returned by type.empty. */
export interface Empty {
  readonly kind: 'empty'
}

export type Method = 'get' | 'post' | 'put' | 'patch' | 'delete' | 'head' | 'options'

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

interface MethodDef {
  readonly params?: ParamsDef
  readonly query?: QueryDef
  readonly hash?: HashDef
}

/** A MethodDef or Empty, read only for its query. */
export interface QueryHolder {
  // Empty は query を持たないので、kind を共通のプロパティにして弱い型の検査を通す
  readonly kind?: Empty['kind']
  readonly query?: QueryDef
}

export type MethodsDef = { readonly [M in Method]?: MethodDef | Empty }

/** The marker returned by type.route({...}). */
export interface Route<M extends MethodsDef = MethodsDef> {
  readonly kind: 'route'
  readonly methods: M
}

export type RouteDef = Route | Empty

/** Rejects unknown methods and misspelled MethodDef keys in type.route() arguments. */
export type StrictMethods<M> = {
  [K in keyof M]: K extends Method
    ? M[K] extends Empty
      ? M[K]
      : M[K] & { [P in Exclude<keyof M[K], keyof MethodDef>]: never }
    : never
}

// ---- 呼び出し引数 ----

type Simplify<T> = { [K in keyof T]: T[K] } & {}

type QueryArgs<Q extends QueryDef> = Simplify<
  {
    [K in keyof Q as undefined extends Infer<Q[K]> ? never : K]: Infer<Q[K]>
  } & {
    [K in keyof Q as undefined extends Infer<Q[K]> ? K : never]?: Infer<Q[K]>
  }
>

type HasRequiredKey<T> = Partial<T> extends T ? false : true

/** Accepts either the full name or its shorthand, but not both. */
type Alias<Long extends string, Short extends string, V, Required extends boolean> = Required extends true
  ? ({ [K in Long]: V } & { [K in Short]?: never }) | ({ [K in Short]: V } & { [K in Long]?: never })
  : ({ [K in Long]?: V } & { [K in Short]?: never }) | ({ [K in Short]?: V } & { [K in Long]?: never })

/** The params argument type whose Optional keys can be omitted. */
type PartialParamsArgs<Ps, Optional> = Simplify<
  { [K in keyof Ps as K extends Optional ? never : K]: Infer<Ps[K]> } & {
    [K in keyof Ps as K extends Optional ? K : never]?: Infer<Ps[K]>
  }
>

/** Keys of [[...x]] segments in path P can be omitted, and so can params when all of its keys can. */
type ParamsPart<D, P extends string> = D extends { readonly params: infer Ps extends object }
  ? [OptionalParams<P>] extends [never]
    ? Alias<'params', 'p', { [K in keyof Ps]: Infer<Ps[K]> }, true>
    : PartialParamsArgs<Ps, OptionalParams<P>> extends infer Args
      ? Alias<'params', 'p', Args, HasRequiredKey<Args>>
      : never
  : unknown

/** The query definition's argument type. */
type QueryInput<D> = D extends { readonly query: infer Q extends QueryDef } ? QueryArgs<Q> : never

/**
 * Adds no type, only the JSDoc of the query definition's keys.
 * It must not be QueryInput<D> itself: when the argument's type is identical to an intersection member,
 * TypeScript matches the two and infers nothing for Q.
 */
type QueryKeyDocs<D> = { [K in keyof QueryInput<D>]: unknown }

/**
 * Q inferred from the call, with keys outside the definition rejected.
 * Without QueryKeyDocs<D> the keys point only at the call site and lose the definition's JSDoc.
 */
type ExactQuery<D, Q> = Q & QueryKeyDocs<D> & { [K in Exclude<keyof Q, keyof QueryInput<D>>]: never }

type QueryPart<D, Q> = D extends { readonly query: QueryDef }
  ? Alias<'query', 'q', ExactQuery<D, Q>, HasRequiredKey<QueryInput<D>>>
  : unknown

/** The hash definition's argument type. */
type HashInput<D> = D extends { readonly hash: infer H extends HashDef } ? Infer<H> : never

/**
 * Adds no type, only the JSDoc of definition key K, by mapping it like Pick.
 * Kept as its own alias because TypeScript 7.0 drops the JSDoc when this is inlined into an intersection.
 */
type KeyDoc<D, K extends keyof D> = { [P in K]?: unknown }

/** KeyDoc renamed to Name. Only TypeScript 7.1 and later show the JSDoc of a renamed key. */
type RenamedKeyDoc<D, K extends keyof D, Name extends string> = {
  [P in keyof D as P extends K ? Name : never]?: unknown
}

type HashPart<D, H> = D extends { readonly hash: HashDef }
  ? Alias<'hash', 'h', H, undefined extends HashInput<D> ? false : true> &
      KeyDoc<D, 'hash'> &
      RenamedKeyDoc<D, 'hash', 'h'>
  : unknown

/** Call arguments for method definition D on path P, supporting full and shorthand names. */
type MethodArgs<D, P extends string, Q = QueryInput<D>, H = HashInput<D>> = ParamsPart<D, P> &
  QueryPart<D, Q> &
  HashPart<D, H>

type HasAnyArg<D> = D extends { readonly params: ParamsDef } | { readonly query: QueryDef } | { readonly hash: HashDef }
  ? true
  : false

/** The call signature for method definition D. Arguments are optional when no values are required. */
type MethodFn<D, B, P extends string> =
  HasAnyArg<D> extends false
    ? () => UrlResult<B, P, D, never, never>
    : HasRequiredKey<MethodArgs<D, P>> extends true
      ? <const Q extends QueryInput<D> = never, const H extends HashInput<D> = never>(
          args: MethodArgs<D, P, Q, H>,
        ) => UrlResult<B, P, D, Q, H>
      : <const Q extends QueryInput<D> = never, const H extends HashInput<D> = never>(
          args?: MethodArgs<D, P, Q, H>,
        ) => UrlResult<B, P, D, Q, H>

// ---- ルートオブジェクト ----

type MethodsOf<R> = R extends Route<infer M> ? M : { readonly get: Empty }

type EncodedParam<S> =
  Infer<S> extends infer V ? (V extends string ? string : V extends number ? number : never) : never

/** [...x] and [[...x]] take the preceding / with them ('' when empty, otherwise '/a/b'), except the second / of ://. */
type VariadicSegment<Before extends string> = Before extends `${string}://`
  ? `${Before}${string}`
  : `${Before extends `${infer Head}/` ? Head : Before}${'' | `/${string}`}`

/** Prefix is the base URL joined in front of P, so that a variadic right after it can see a preceding ://. */
type ReplacePathParams<P extends string, D, Prefix extends string = '', Param extends PathParam = FirstParam<P>> = [
  Param,
] extends [never]
  ? `${Prefix}${P}`
  : D extends { readonly params: infer Ps extends object }
    ? Param['name'] extends keyof Ps
      ? `${Param['kind'] extends 'normal'
          ? `${Prefix}${Param['before']}${EncodedParam<Ps[Param['name']]>}`
          : VariadicSegment<`${Prefix}${Param['before']}`>}${ReplacePathParams<Param['after'], D>}`
      : never
    : never

/** Whether to drop the trailing / of B is decided by the key before substitution, as at runtime. */
type JoinBase<B, Key extends string> = B extends string
  ? B extends `${infer Before}/`
    ? Key extends `/${string}`
      ? Before
      : B
    : B
  : ''

/** An empty URL becomes '/', except for the key '' which has nothing to substitute. */
type RootIfEmpty<Url extends string, Key extends string> = Url extends '' ? (Key extends '' ? '' : '/') : Url

// ---- クエリ文字列 ----

/** Characters URLSearchParams leaves unencoded in keys, in code unit order (the order of URLSearchParams.sort()). */
type KeyChars = '*-.0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ_abcdefghijklmnopqrstuvwxyz'

type IsSafeKey<K extends string> = K extends `${infer C}${infer Rest}`
  ? KeyChars extends `${string}${C}${string}`
    ? IsSafeKey<Rest>
    : false
  : true

type CharLess<A extends string, B extends string> = KeyChars extends `${string}${A}${string}${B}${string}`
  ? true
  : false

type KeyLess<A extends string, B extends string> = A extends `${infer A1}${infer AR}`
  ? B extends `${infer B1}${infer BR}`
    ? A1 extends B1
      ? KeyLess<AR, BR>
      : CharLess<A1, B1>
    : false
  : B extends ''
    ? false
    : true

/** One member of union U. Which one is unspecified, which is fine because the result is sorted. */
type AnyOf<U> = (U extends U ? (x: (u: U) => void) => void : never) extends (x: infer I) => void
  ? I extends (u: infer M) => void
    ? M
    : never
  : never

type InsertKey<K extends string, Sorted extends string[]> = Sorted extends [
  infer H extends string,
  ...infer Rest extends string[],
]
  ? KeyLess<K, H> extends true
    ? [K, ...Sorted]
    : [H, ...InsertKey<K, Rest>]
  : [K]

/** Insertion sort over the union. */
type SortKeys<U extends string, Sorted extends string[] = []> = [U] extends [never]
  ? Sorted
  : AnyOf<U> extends infer K extends string
    ? SortKeys<Exclude<U, K>, InsertKey<K, Sorted>>
    : Sorted

/** Keys that always appear in the query string. */
type PresentKeys<Q> = {
  [K in keyof Q & string]-?: HasRequiredKey<Pick<Q, K>> extends false
    ? never
    : undefined extends Q[K]
      ? never
      : Q[K] extends readonly unknown[]
        ? Q[K] extends readonly [unknown, ...unknown[]]
          ? K
          : never
        : K
}[keyof Q & string]

/** Keys that never appear: undefined values and empty arrays. */
type AbsentKeys<Q> = {
  [K in keyof Q & string]-?: [Exclude<Q[K], undefined>] extends [never]
    ? K
    : Exclude<Q[K], undefined> extends readonly []
      ? K
      : never
}[keyof Q & string]

/** Numbers and booleans keep their form. Strings are encoded and arrays repeat the key, so both are `${string}`. */
type QueryValueString<V> = [Exclude<V, undefined>] extends [number]
  ? `${number}`
  : [Exclude<V, undefined>] extends [boolean]
    ? `${boolean}`
    : string

/** Pairs in key order. Each optional key doubles the union, so after 4 optional keys the rest is `${string}`. */
type QueryPairs<Q, Keys, Present, Optional extends unknown[] = []> = Keys extends [
  infer K extends keyof Q & string,
  ...infer Rest,
]
  ? K extends Present
    ? `&${K}=${QueryValueString<Q[K]>}${QueryPairs<Q, Rest, Present, Optional>}`
    : Optional['length'] extends 4
      ? [Present & Rest[number]] extends [never]
        ? '' | `&${string}`
        : `&${string}`
      : `${'' | `&${K}=${QueryValueString<Q[K]>}`}${QueryPairs<Q, Rest, Present, [...Optional, unknown]>}`
  : ''

type QueryFromPairs<S> = S extends `&${infer Rest}` ? `?${Rest}` : ''

type QueryString<Q> = [Q] extends [never]
  ? ''
  : false extends IsSafeKey<keyof Q & string>
    ? '' | `?${string}`
    : QueryFromPairs<QueryPairs<Q, SortKeys<Exclude<keyof Q & string, AbsentKeys<Q>>>, PresentKeys<Q>>>

/** Empty strings and undefined add no hash. */
type HashString<H> = [H] extends [never]
  ? ''
  : H extends undefined | ''
    ? ''
    : H extends number
      ? `#${string}`
      : '' extends H
        ? '' | `#${string}`
        : `#${string}`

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
type HashSuffix<D, H> = D extends { readonly hash: HashDef } ? HashString<H> : ''

type UrlResult<
  B,
  P extends string,
  D,
  Q,
  H,
> = `${RootIfEmpty<ReplacePathParams<P, D, JoinBase<B, P>>, P>}${QuerySuffix<D, Q>}${HashSuffix<D, H>}`

type RouteObject<P extends string, R, B> = {
  readonly [K in keyof MethodsOf<R> & Method]: MethodFn<MethodsOf<R>[K], B, P>
} & (MethodsOf<R> extends { readonly get: infer G } ? MethodFn<G, B, P> : unknown)

export type Routes<R, B = string | undefined> = {
  readonly [P in keyof R]: P extends string ? RouteObject<P, R[P], B> : never
}

// ---- パス解析 ----

type ParamKind = 'normal' | 'variadic' | 'optional'

/** A bracket segment of a path: the text before it, its name without brackets and ..., its kind, and the text after it. */
interface PathParam<
  Before extends string = string,
  Name extends string = string,
  Kind extends ParamKind = ParamKind,
  After extends string = string,
> {
  readonly before: Before
  readonly name: Name
  readonly kind: Kind
  readonly after: After
}

/** The first bracket segment of P. '[[...x]]' is optional, '[...x]' is variadic, anything else is normal. */
type FirstParam<P extends string> = P extends `${infer Before}[${infer Inner}]${infer After}`
  ? Inner extends `[...${infer Name}`
    ? PathParam<Before, Name, 'optional', SkipClosingBracket<After>>
    : Inner extends `...${infer Name}`
      ? PathParam<Before, Name, 'variadic', SkipClosingBracket<After>>
      : PathParam<Before, Inner, 'normal', After>
  : never

/** The runtime takes one extra ] after a variadic segment, as in '[...x]]'. */
type SkipClosingBracket<After extends string> = After extends `]${infer Rest}` ? Rest : After

/** A union of the bracket segments of P, each with the text before it relative to the previous segment. */
type PathParamList<P extends string> =
  FirstParam<P> extends infer Param ? (Param extends PathParam ? Param | PathParamList<Param['after']> : never) : never

/** '/users/[id]/files/[[...rest]]' → 'id' | 'rest' */
type PathParams<P extends string> = PathParamList<P>['name']

/** The [...x] and [[...x]] segments of P. */
type VariadicParamList<P extends string> = Extract<PathParamList<P>, PathParam<string, string, 'variadic' | 'optional'>>

/** Names of [...x] and [[...x]]. */
type VariadicParams<P extends string> = VariadicParamList<P>['name']

/** Names of [[...x]]. */
type OptionalParams<P extends string> = Extract<PathParamList<P>, PathParam<string, string, 'optional'>>['name']

/** True when a [...x] or [[...x]] does not directly follow /. */
type HasMisplacedVariadic<P extends string> = [Exclude<VariadicParamList<P>['before'], `${string}/`>] extends [never]
  ? false
  : true

// ---- 定義の検証 ----

type ExpectedParams<P extends string> = {
  [K in PathParams<P>]: K extends OptionalParams<P>
    ? Schema<readonly ParamValue[] | undefined>
    : K extends VariadicParams<P>
      ? Schema<readonly ParamValue[]>
      : Schema<ParamValue>
}

type ValidateMethod<P extends string, D> = [PathParams<P>] extends [never]
  ? D extends Empty
    ? D
    : D & { readonly params?: undefined }
  : D extends Empty
    ? { readonly params: ExpectedParams<P> }
    : D extends { readonly params: infer Ps }
      ? D & {
          readonly params: {
            [K in keyof Ps]: K extends PathParams<P> ? unknown : never
          } & ExpectedParams<P>
        }
      : D & { readonly params: ExpectedParams<P> }

type ValidateRoute<P extends string, R> =
  R extends Route<infer M> ? Route<{ [K in keyof M]: ValidateMethod<P, M[K]> }> : ValidateMethod<P, R>

/** Error message for a route key containing ?. */
type QueryInKeyError = 'キーに ? は含められません'

/** Error message for a [...x] or [[...x]] that does not directly follow /. */
type VariadicKeyError = '可変長パラメータは / の直後に置いてください'

/** Error message for a [...] or [[...]] without a name, which the runtime does not treat as variadic. */
type VariadicNameError = '可変長パラメータには名前を付けてください'

/** Checks that paths and params keys match, and rejects ? and misplaced or unnamed variadic params in keys. Mismatches cause type errors. */
type ValidateRoutes<R> = {
  [P in keyof R]: P extends string
    ? P extends `${string}?${string}`
      ? QueryInKeyError
      : HasMisplacedVariadic<P> extends true
        ? VariadicKeyError
        : '' extends VariadicParams<P>
          ? VariadicNameError
          : ValidateRoute<P, R[P]>
    : never
}

/** Error message for a key that does not start with / when baseUrl is set. */
type BaseUrlKeyError = 'baseUrl を指定したときはキーを / で始まるパスにしてください'

/** Checks that keys start with /, but not //, when baseUrl is set. */
type ValidateBaseUrl<R, B> = [B] extends [undefined]
  ? unknown
  : {
      [P in keyof R]: P extends `//${string}` ? BaseUrlKeyError : P extends `/${string}` ? unknown : BaseUrlKeyError
    }

/** Validates route definitions against path params and baseUrl. Used for wrapper function arguments. */
export type ValidRoutes<R, B = undefined> = R & ValidateRoutes<R> & ValidateBaseUrl<R, B>

/** The arguments to defineRoutes. */
export interface RoutesConfig<R, B = undefined> {
  baseUrl?: B
  routes: ValidRoutes<R, B>
}

// ---- 公開型ユーティリティ ----

/** A union of route paths. */
export type RoutePath<T> = keyof T & string

/** A union of HTTP methods defined for path P. For a union of paths, returns the methods common to all of them. */
export type RouteMethod<T, P extends RoutePath<T>> = keyof T[P] & Method

/** A union of route paths that define method M. Distributes over unions of M. */
export type RoutesByMethod<T, M extends Method> = M extends M
  ? { [P in RoutePath<T>]: M extends keyof T[P] ? P : never }[RoutePath<T>]
  : never

/** Call arguments for path P and method M. Returns never for methods with no arguments; distributes over unions of M. */
export type RouteArgs<T, P extends RoutePath<T>, M extends keyof T[P] & Method> = M extends M
  ? T[P][M] extends (...args: infer A) => string
    ? Exclude<A[0], undefined>
    : never
  : never

/** Flattens intersections and drops readonly, so the result can annotate a variable passed back to the call. */
type Writable<T> = { -readonly [K in keyof T]: T[K] }

/** The value of key K in call arguments A, without undefined. Returns never when A has no such key. */
type ArgValue<A, K extends string> = [A] extends [never]
  ? never
  : K extends keyof A
    ? Writable<Exclude<A[K], undefined>>
    : never

/** The params value for path P and method M. Returns never for methods with no params; distributes over unions of M. */
export type RouteParams<T, P extends RoutePath<T>, M extends keyof T[P] & Method> = M extends M
  ? ArgValue<RouteArgs<T, P, M>, 'params'>
  : never

/** The query value for path P and method M. Returns never for methods with no query; distributes over unions of M. */
export type RouteQuery<T, P extends RoutePath<T>, M extends keyof T[P] & Method> = M extends M
  ? ArgValue<RouteArgs<T, P, M>, 'query'>
  : never

/** The hash value for path P and method M. Returns never for methods with no hash; distributes over unions of M. */
export type RouteHash<T, P extends RoutePath<T>, M extends keyof T[P] & Method> = M extends M
  ? ArgValue<RouteArgs<T, P, M>, 'hash'>
  : never

/** The URL type that path P and method M return, covering every call; distributes over unions of M. */
export type RouteUrl<T, P extends RoutePath<T>, M extends keyof T[P] & Method> = M extends M
  ? T[P][M] extends (...args: infer _Args) => infer Url
    ? Url
    : never
  : never
