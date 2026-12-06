import { expectTypeOf, test } from 'vitest'
import { defineRoutes, type Empty, type, type ValidRoutes } from '../src'

type QueryInKeyRoute = ValidRoutes<{ '/search?lang=ja': Empty }>['/search?lang=ja']
type HashRouterRoute = ValidRoutes<{ '/#/users': Empty }>['/#/users']
type MisplacedVariadicRoute = ValidRoutes<{ '/a-[...p]': Empty }>['/a-[...p]']
type UnnamedVariadicRoute = ValidRoutes<{ '/[...]': Empty }>['/[...]']

test('正しい定義は通る', () => {
  defineRoutes({
    routes: {
      '/a': type.empty,
      '/b': type.route({
        get: { query: { x: type.string } },
        post: type.empty,
      }),
      '/c/[id]': type.route({
        get: { params: { id: type.number } },
        delete: { params: { id: type.string } },
      }),
      '/d/[a]/e/[b]': type.route({
        put: { params: { a: type.number, b: type.string } },
      }),
    },
  })
})

test('パスにある params の書き漏れはエラー', () => {
  defineRoutes({
    routes: {
      // @ts-expect-error params がない
      '/a/[id]': type.route({ get: { query: { x: type.string } } }),
    },
  })
  defineRoutes({
    routes: {
      // @ts-expect-error type.empty だが params が必要
      '/a/[id]': type.empty,
    },
  })
  defineRoutes({
    routes: {
      // @ts-expect-error メソッドの type.empty だが params が必要
      '/a/[id]': type.route({ delete: type.empty }),
    },
  })
  defineRoutes({
    routes: {
      // @ts-expect-error id2 がない
      '/a/[id]/[id2]': type.route({ get: { params: { id: type.number } } }),
    },
  })
})

test('パスにない params キーはエラー', () => {
  defineRoutes({
    routes: {
      // @ts-expect-error extra はパスにない
      '/a/[id]': type.route({
        get: { params: { id: type.number, extra: type.string } },
      }),
    },
  })
  defineRoutes({
    routes: {
      // @ts-expect-error パスに [..] がないのに params
      '/a': type.route({ get: { params: { id: type.number } } }),
    },
  })
})

test('複数メソッド・複数パラメータ・空の params', () => {
  defineRoutes({
    routes: {
      // @ts-expect-error post だけ params がない
      '/a/[id]': type.route({
        get: { params: { id: type.number } },
        post: { query: { x: type.string } },
      }),
    },
  })
  defineRoutes({
    routes: {
      // @ts-expect-error 複数パラメータで余分なキー z
      '/a/[x]/[y]': type.route({
        get: { params: { x: type.number, y: type.number, z: type.number } },
      }),
    },
  })
  defineRoutes({
    routes: {
      // @ts-expect-error パラメータのあるパスに params: {}
      '/a/[id]': type.route({ get: { params: {} } }),
    },
  })
  defineRoutes({
    routes: {
      // @ts-expect-error パラメータのないパスに params: {}
      '/a': type.route({ get: { params: {} } }),
    },
  })
})

test('キーに ? を含むパスはエラー、ハッシュルーターの # は許可する', () => {
  defineRoutes({
    routes: {
      '/#/users/[id]': type.route({ get: { params: { id: type.number } } }),
    },
  })
  defineRoutes({
    routes: {
      // @ts-expect-error キーに ? は含められない
      '/search?lang=ja': type.empty,
    },
  })
  defineRoutes({
    routes: {
      // @ts-expect-error 絶対 URL でもキーに ? は含められない
      'https://example.com/search?a=1': type.empty,
    },
  })
  defineRoutes({
    routes: {
      // @ts-expect-error パラメータ付きでもキーに ? は含められない
      '/users/[id]?tab=1': type.route({ get: { params: { id: type.number } } }),
    },
  })
  defineRoutes({
    routes: {
      // @ts-expect-error 省略可能パラメータ風の ? もキーに含められない
      '/users/[id?]': type.route({ get: { params: { 'id?': type.number } } }),
    },
  })
  defineRoutes({
    baseUrl: 'https://api.example.com',
    routes: {
      // @ts-expect-error baseUrl 指定時でもキーに ? は含められない
      '/search?lang=ja': type.empty,
    },
  })

  expectTypeOf<QueryInKeyRoute extends string ? true : false>().toEqualTypeOf<true>()
  expectTypeOf<HashRouterRoute extends string ? true : false>().toEqualTypeOf<false>()
})

test('可変長パラメータの定義', () => {
  defineRoutes({
    routes: {
      '/docs/[[...slug]]': type.route({ get: { params: { slug: type.array(type.string) } } }),
      '/opt/[[...slug]]': type.route({ get: { params: { slug: type.optional(type.array(type.string)) } } }),
      '/files/[...path]': type.route({
        get: { params: { path: type.array(type.union([type.string, type.number])) } },
      }),
      '/a/[id]/[...rest]': type.route({ get: { params: { id: type.number, rest: type.array(type.string) } } }),
    },
  })
  defineRoutes({
    routes: {
      // @ts-expect-error 可変長に配列でないスキーマ
      '/f/[...p]': type.route({ get: { params: { p: type.string } } }),
    },
  })
  defineRoutes({
    routes: {
      // @ts-expect-error 可変長に真偽値の配列
      '/f/[...p]': type.route({ get: { params: { p: type.array(type.boolean) } } }),
    },
  })
  defineRoutes({
    routes: {
      // @ts-expect-error 通常パラメータに配列のスキーマ
      '/u/[id]': type.route({ get: { params: { id: type.array(type.string) } } }),
    },
  })
  defineRoutes({
    routes: {
      // @ts-expect-error 通常パラメータに optional
      '/u/[id]': type.route({ get: { params: { id: type.optional(type.string) } } }),
    },
  })
  defineRoutes({
    routes: {
      // @ts-expect-error [[...x]] に配列でないスキーマ
      '/d/[[...slug]]': type.route({ get: { params: { slug: type.string } } }),
    },
  })
  defineRoutes({
    routes: {
      // @ts-expect-error [[...x]] に配列でない optional
      '/d/[[...slug]]': type.route({ get: { params: { slug: type.optional(type.string) } } }),
    },
  })
  defineRoutes({
    routes: {
      // @ts-expect-error [...x] は必須なので optional は不可
      '/f/[...p]': type.route({ get: { params: { p: type.optional(type.array(type.string)) } } }),
    },
  })
  defineRoutes({
    routes: {
      // @ts-expect-error 名前は ... を除いたもの
      '/f/[...p]': type.route({ get: { params: { '...p': type.array(type.string) } } }),
    },
  })
  defineRoutes({
    routes: {
      // @ts-expect-error / の直後にない可変長
      '/a-[...p]': type.route({ get: { params: { p: type.array(type.string) } } }),
    },
  })
  defineRoutes({
    routes: {
      // @ts-expect-error 先頭の / がない可変長
      '[[...p]]': type.route({ get: { params: { p: type.array(type.string) } } }),
    },
  })
  defineRoutes({
    routes: {
      // @ts-expect-error 直前のパラメータに続く可変長
      '/a/[id][...p]': type.route({ get: { params: { id: type.number, p: type.array(type.string) } } }),
    },
  })

  defineRoutes({
    routes: {
      // @ts-expect-error 名前のない可変長
      '/[...]': type.route({ get: { params: { '': type.array(type.string) } } }),
    },
  })
  defineRoutes({
    routes: {
      // @ts-expect-error 名前のない省略可能な可変長
      '/[[...]]': type.route({ get: { params: { '': type.array(type.string) } } }),
    },
  })

  expectTypeOf<
    MisplacedVariadicRoute extends '可変長パラメータは / の直後に置いてください' ? true : false
  >().toEqualTypeOf<true>()
  expectTypeOf<
    UnnamedVariadicRoute extends '可変長パラメータには名前を付けてください' ? true : false
  >().toEqualTypeOf<true>()
})
