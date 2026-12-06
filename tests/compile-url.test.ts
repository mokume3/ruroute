import { describe, expect, test } from 'vitest'
import { compileUrl } from '../src/compile-url'

describe('compileUrl: baseUrl とパス', () => {
  test('baseUrl なしはパスのみ', () => {
    expect(compileUrl(undefined, '/users')()).toBe('/users')
  })

  test('baseUrl とキーの境目の / を1つにする', () => {
    expect(compileUrl('https://api.example.com', '/users')()).toBe('https://api.example.com/users')
    expect(compileUrl('https://api.example.com/', '/users')()).toBe('https://api.example.com/users')
    expect(compileUrl('/users', '/[id]')({ id: 1 })).toBe('/users/1')
  })

  test('独自スキームの baseUrl でも // を保つ', () => {
    expect(compileUrl('myapp://', '/items/[id]')({ id: 1 })).toBe('myapp://items/1')
    expect(compileUrl('file:///', '/x')()).toBe('file:///x')
    expect(compileUrl('myapp://host', '/items')()).toBe('myapp://host/items')
  })

  test('キーが / で始まらなければ baseUrl をそのまま連結する', () => {
    expect(compileUrl('https://a.example.com/', 'users')()).toBe('https://a.example.com/users')
  })

  test('絶対 URL・独自スキームのキー', () => {
    expect(compileUrl(undefined, 'https://api.example3.com/users/[id]')({ id: 1 })).toBe(
      'https://api.example3.com/users/1',
    )
    expect(compileUrl(undefined, 'myapp://path/to/[id]')({ id: 1 })).toBe('myapp://path/to/1')
  })

  test('baseUrl の [ ] はパラメータとして扱わない', () => {
    expect(compileUrl('http://[::1]:8080', '/users/[id]')({ id: 1 })).toBe('http://[::1]:8080/users/1')
  })
})

describe('compileUrl: params', () => {
  test('[ ] が空・閉じていないパスはそのまま出力する', () => {
    expect(compileUrl(undefined, '/x/[]')()).toBe('/x/[]')
    expect(compileUrl(undefined, '/x/[a')()).toBe('/x/[a')
  })

  test('params を置換しエンコードする', () => {
    expect(
      compileUrl(
        undefined,
        '/users/[id]/posts/[postId]',
      )({
        id: 1,
        postId: 'a/b c',
      }),
    ).toBe('/users/1/posts/a%2Fb%20c')
  })

  test('パラメータの位置: 先頭・末尾・連続・同じ名前が2回', () => {
    expect(compileUrl(undefined, '[a]/x')({ a: 1 })).toBe('1/x')
    expect(compileUrl(undefined, '/x/[a]')({ a: 1 })).toBe('/x/1')
    expect(compileUrl(undefined, '/[a][b]')({ a: 1, b: 2 })).toBe('/12')
    expect(compileUrl(undefined, '/[a]/[a]')({ a: 'z' })).toBe('/z/z')
  })

  test('encodeURIComponent が変換しない文字だけの値はそのまま出力する', () => {
    expect(compileUrl(undefined, '/x/[a]')({ a: "aZ09-_.~!*'()" })).toBe("/x/aZ09-_.~!*'()")
    expect(compileUrl(undefined, '/x/[a]')({ a: -1.5 })).toBe('/x/-1.5')
  })

  test('変換が要る文字を含む値は encodeURIComponent と同じ出力にする', () => {
    expect(compileUrl(undefined, '/x/[a]')({ a: 'あ' })).toBe('/x/%E3%81%82')
    expect(compileUrl(undefined, '/x/[a]')({ a: 'a+b&c=d?e#f' })).toBe('/x/a%2Bb%26c%3Dd%3Fe%23f')
    expect(compileUrl(undefined, '/x/[a]')({ a: 1e21 })).toBe('/x/1e%2B21')
  })

  test('params を渡さなければ "undefined" になる(検証しない)', () => {
    expect(compileUrl(undefined, '/users/[id]')()).toBe('/users/undefined')
  })
})

describe('compileUrl: query', () => {
  test('undefined は省略、配列は同じキーを繰り返す', () => {
    expect(
      compileUrl(undefined, '/users')(undefined, {
        page: undefined,
        tag: ['a', 'b c'],
        active: true,
        n: 0,
      }),
    ).toBe('/users?active=true&n=0&tag=a&tag=b%20c')
  })

  test('キー順に並べ、同じキーの値の順は保つ', () => {
    expect(compileUrl(undefined, '/x')(undefined, { b: '1', a: ['y', 'x'], B: '2' })).toBe('/x?B=2&a=y&a=x&b=1')
  })

  test('空白は %20、+ は %2B', () => {
    expect(compileUrl(undefined, '/s')(undefined, { q: 'a b+c' })).toBe('/s?q=a%20b%2Bc')
  })

  test('出力するクエリがなければ ? を付けない', () => {
    expect(compileUrl(undefined, '/users')(undefined, {})).toBe('/users')
    expect(compileUrl(undefined, '/users')(undefined, { a: undefined })).toBe('/users')
    expect(compileUrl(undefined, '/users')(undefined, { tag: [] })).toBe('/users')
  })

  test('1 キーだけの配列でも要素の順を保つ', () => {
    expect(compileUrl(undefined, '/x')(undefined, { tag: ['b', 'a'] })).toBe('/x?tag=b&tag=a')
  })

  test('最初の有効キーが配列で、2 つ目がスカラーでもキー順に並ぶ', () => {
    expect(compileUrl(undefined, '/x')(undefined, { tag: ['b', 'a'], active: true })).toBe('/x?active=true&tag=b&tag=a')
  })

  test('空配列や undefined が混ざっても正しく出力する', () => {
    expect(compileUrl(undefined, '/x')(undefined, { a: [], b: 1 })).toBe('/x?b=1')
    expect(compileUrl(undefined, '/x')(undefined, { b: 1, a: [] })).toBe('/x?b=1')
    expect(compileUrl(undefined, '/x')(undefined, { a: undefined, b: 2, c: undefined })).toBe('/x?b=2')
  })

  test('null は検証せず "null" として出力する', () => {
    const query = { a: null } as unknown as Record<string, string>
    expect(compileUrl(undefined, '/x')(undefined, query)).toBe('/x?a=null')
  })

  test('query に null を渡しても例外にせず ? を付けない(検証しない)', () => {
    const query = null as unknown as Record<string, string>
    expect(compileUrl(undefined, '/x')(undefined, query)).toBe('/x')
  })

  test('配列の要素は検証せず String() で文字列化する', () => {
    const query = { tag: ['a', undefined] } as unknown as Record<string, string[]>
    expect(compileUrl(undefined, '/x')(undefined, query)).toBe('/x?tag=a&tag=undefined')
  })

  test('boolean の false と空配列', () => {
    expect(compileUrl(undefined, '/x')(undefined, { a: false, tag: [] })).toBe('/x?a=false')
  })
})

describe('compileUrl: hash', () => {
  test('hash はクエリの後ろにエンコードして付ける', () => {
    expect(compileUrl(undefined, '/docs')(undefined, { a: 'x' }, 'sec 1')).toBe('/docs?a=x#sec%201')
    expect(compileUrl(undefined, '/docs')(undefined, undefined, 0)).toBe('/docs#0')
  })

  test('undefined と空文字は # を付けない', () => {
    expect(compileUrl(undefined, '/docs')(undefined, undefined, undefined)).toBe('/docs')
    expect(compileUrl(undefined, '/docs')(undefined, undefined, '')).toBe('/docs')
  })

  test('変換しない文字だけの hash はそのまま、それ以外はエンコードする', () => {
    expect(compileUrl(undefined, '/docs')(undefined, undefined, "a-_.~!*'()")).toBe("/docs#a-_.~!*'()")
    expect(compileUrl(undefined, '/docs')(undefined, undefined, 'あ/b')).toBe('/docs#%E3%81%82%2Fb')
    expect(compileUrl(undefined, '/docs')(undefined, undefined, Number.NaN)).toBe('/docs#NaN')
  })

  test('hash に null を渡しても # を付けない(検証しない)', () => {
    const hash = null as unknown as string
    expect(compileUrl(undefined, '/docs')(undefined, undefined, hash)).toBe('/docs')
  })
})

describe('compileUrl: 繰り返し呼び出し', () => {
  test('同じ関数を繰り返し呼んでも結果が混ざらない', () => {
    const user = compileUrl('https://a.example.com', '/u/[id]')
    expect(user({ id: 1 }, { q: 'x' }, 'h')).toBe('https://a.example.com/u/1?q=x#h')
    expect(user({ id: 2 })).toBe('https://a.example.com/u/2')

    const search = compileUrl(undefined, '/s')
    expect(search(undefined, { a: '1' }, 'h')).toBe('/s?a=1#h')
    expect(search()).toBe('/s')
  })
})

describe('compileUrl: 可変長パラメータ', () => {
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

  test('空の可変長でも :// の / は消さない', () => {
    const customScheme = compileUrl('myapp://', '/[[...s]]')
    expect(customScheme()).toBe('myapp://')
    expect(customScheme({ s: [] })).toBe('myapp://')
    expect(customScheme({ s: ['a'] })).toBe('myapp://a')
    expect(customScheme({ s: ['a', 'b'] })).toBe('myapp://a/b')
    expect(compileUrl(undefined, 'schema://[[...p]]')()).toBe('schema://')
    expect(compileUrl(undefined, 'schema://[[...p]]')({ p: ['a'] })).toBe('schema://a')
  })

  test('途中の可変長が空でも :// の / は消さない', () => {
    expect(compileUrl(undefined, 'schema://[[...p]]/edit')()).toBe('schema:///edit')
    expect(compileUrl(undefined, 'schema://[[...p]]/edit')({ p: ['a'] })).toBe('schema://a/edit')
  })

  test(':// に属さない / は空の可変長と一緒に消す', () => {
    expect(compileUrl('file:///', '/[[...s]]')()).toBe('file://')
    expect(compileUrl('myapp://host/', '/[[...s]]')()).toBe('myapp://host')
  })

  test('配列以外の値は何も出力しない(検証しない)', () => {
    const files = compileUrl(undefined, '/files/[...path]')
    expect(files({ path: 'ab' })).toBe('/files')
    expect(files({ path: 12 })).toBe('/files')
  })
})

describe('compileUrl: 可変長の判定は分割時に確定する', () => {
  test('先頭が . の通常パラメータは可変長扱いしない', () => {
    expect(compileUrl(undefined, '/x/[.a]')({ '.a': 1 })).toBe('/x/1')
  })

  test('通常パラメータ直後の ] は残す', () => {
    expect(compileUrl(undefined, '/x/[a]]')({ a: 1 })).toBe('/x/1]')
  })

  test('[...x]] の余分な ] は可変長の一部として取り込む', () => {
    expect(compileUrl(undefined, '/x/[...a]]')({ a: ['b'] })).toBe('/x/b')
    expect(compileUrl(undefined, '/x/[...a]]')({ a: [] })).toBe('/x')
  })

  test('[[...x]] に複数要素', () => {
    expect(compileUrl(undefined, '/[[...s]]')({ s: ['a', 'b'] })).toBe('/a/b')
  })
})
