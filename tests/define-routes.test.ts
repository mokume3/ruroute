import { describe, expect, test } from 'vitest'
import { defineRoutes, type } from '../src'

const routes = defineRoutes({
  baseUrl: 'https://api.example.com',
  routes: {
    '/health': type.empty,
    '/users': type.route({
      get: { query: { page: type.optional(type.number) } },
      post: type.empty,
    }),
    '/users/[id]': type.route({
      get: { params: { id: type.number }, hash: type.optional(type.string) },
      delete: { params: { id: type.number } },
    }),
    '/delete-only': type.route({ delete: type.empty }),
  },
})

describe('defineRoutes', () => {
  test('直接呼び出しは get の URL', () => {
    expect(routes['/health']()).toBe('https://api.example.com/health')
    expect(routes['/health'].get()).toBe('https://api.example.com/health')
  })

  test('デフォルト値がなければ、メソッドの関数はルートの関数と同じ', () => {
    expect(routes['/users'].get).toBe(routes['/users'])
    expect(routes['/users'].post).toBe(routes['/users'])
    expect(routes['/users/[id]'].delete).toBe(routes['/users/[id]'])
  })

  test('メソッドごとに呼び出せる', () => {
    expect(routes['/users'].post()).toBe('https://api.example.com/users')
    expect(routes['/users/[id]'].delete({ params: { id: 1 } })).toBe('https://api.example.com/users/1')
    expect(routes['/delete-only'].delete()).toBe('https://api.example.com/delete-only')
  })

  test('patch / head / options でも呼び出せる', () => {
    const r = defineRoutes({
      routes: {
        '/items/[id]': type.route({
          patch: { params: { id: type.number } },
          head: { params: { id: type.number } },
          options: { params: { id: type.number } },
        }),
      },
    })
    expect(r['/items/[id]'].patch({ p: { id: 1 } })).toBe('/items/1')
    expect(r['/items/[id]'].head({ p: { id: 2 } })).toBe('/items/2')
    expect(r['/items/[id]'].options({ p: { id: 3 } })).toBe('/items/3')
    expect(Object.keys(r['/items/[id]'])).toStrictEqual(['patch', 'head', 'options'])
  })

  test('短縮形 p / q / h を正式名に揃える', () => {
    expect(routes['/users']({ q: { page: 2 } })).toBe('https://api.example.com/users?page=2')
    expect(routes['/users/[id]']({ p: { id: 1 }, h: 'top' })).toBe('https://api.example.com/users/1#top')
    expect(routes['/users/[id]']({ params: { id: 1 }, hash: 'top' })).toBe('https://api.example.com/users/1#top')
  })

  test('メソッド経由でも短縮形と正式名を同じ URL にする', () => {
    expect(routes['/users/[id]'].get({ p: { id: 1 }, h: 'top' })).toBe('https://api.example.com/users/1#top')
    expect(routes['/users/[id]'].get({ params: { id: 1 }, hash: 'top' })).toBe('https://api.example.com/users/1#top')
    expect(routes['/users'].get({ q: { page: 2 } })).toBe(routes['/users']({ query: { page: 2 } }))
  })

  test('定義したメソッドだけを持つ', () => {
    expect(Object.keys(routes['/users']).sort()).toStrictEqual(['get', 'post'])
    expect(Object.keys(routes['/health'])).toStrictEqual(['get'])
    expect(Object.keys(routes['/delete-only'])).toStrictEqual(['delete'])
  })

  test('メソッドは定義した順に付く', () => {
    const r = defineRoutes({
      routes: {
        '/x': type.route({ delete: type.empty, get: type.empty }),
      },
    })
    expect(Object.keys(r['/x'])).toStrictEqual(['delete', 'get'])
  })

  test('baseUrl 未指定なら相対パス', () => {
    const r = defineRoutes({ routes: { '/a': type.empty } })
    expect(r['/a']()).toBe('/a')
  })
})

describe('put メソッド', () => {
  test('put も URL を返し、メソッドとして付く', () => {
    const r = defineRoutes({
      routes: {
        '/items/[id]': type.route({
          put: { params: { id: type.number }, query: { force: type.boolean } },
        }),
      },
    })
    expect(r['/items/[id]'].put({ p: { id: 1 }, q: { force: false } })).toBe('/items/1?force=false')
    expect(Object.keys(r['/items/[id]'])).toStrictEqual(['put'])
  })
})

describe('絶対 URL のキー', () => {
  test('baseUrl なしならキーに別ホストの URL を書ける', () => {
    const r = defineRoutes({
      routes: {
        'https://api.example1.com/health': type.empty,
        'https://api.example2.com/users': type.route({
          get: { query: { page: type.optional(type.number) } },
          post: type.empty,
        }),
        'https://api.example3.com/users/[id]': type.route({
          get: {
            params: { id: type.number },
            hash: type.optional(type.string),
          },
        }),
      },
    })
    expect(r['https://api.example1.com/health']()).toBe('https://api.example1.com/health')
    expect(r['https://api.example2.com/users']({ q: { page: 2 } })).toBe('https://api.example2.com/users?page=2')
    expect(r['https://api.example2.com/users'].post()).toBe('https://api.example2.com/users')
    expect(r['https://api.example3.com/users/[id]']({ p: { id: 1 }, h: 'top' })).toBe(
      'https://api.example3.com/users/1#top',
    )
  })

  test('baseUrl が独自スキームでも // を保つ', () => {
    const r = defineRoutes({
      baseUrl: 'myapp://',
      routes: {
        '/items/[id]': type.route({ get: { params: { id: type.number } } }),
      },
    })
    expect(r['/items/[id]']({ p: { id: 1 } })).toBe('myapp://items/1')
  })

  test('空クエリと 1 キー配列クエリ', () => {
    const r = defineRoutes({
      routes: {
        '/search': type.route({
          get: {
            query: {
              page: type.optional(type.number),
              tag: type.optional(type.array(type.string)),
            },
          },
        }),
      },
    })
    expect(r['/search']({ q: {} })).toBe('/search')
    expect(r['/search']({ q: { page: undefined, tag: [] } })).toBe('/search')
    expect(r['/search']({ q: { tag: ['b', 'a'] } })).toBe('/search?tag=b&tag=a')
  })
})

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

  test('デフォルト値の有無が GET と違うメソッドは別の関数になる', () => {
    expect(paged['/users'].get).toBe(paged['/users'])
    expect(paged['/users'].post).not.toBe(paged['/users'])
    expect(paged['/posts'].delete).not.toBe(paged['/posts'])
  })

  test('__proto__ を自分のキーに持つクエリも、デフォルト値のないときと同じく出力する', () => {
    const query = JSON.parse('{"__proto__":"x","keyword":"a"}')
    expect(paged['/users']({ query })).toBe('https://api.example.com/users?__proto__=x&keyword=a&page=1')
    expect(paged['/users'].post({ query })).toBe('https://api.example.com/users?__proto__=x&keyword=a')
  })
})
