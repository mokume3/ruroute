import { describe, expect, test } from 'vitest'
import { compileUrl } from '../src/compile-url'
import { applyQueryDefaults } from '../src/utils/apply-query-defaults'

describe('applyQueryDefaults', () => {
  const DEFAULTS = { page: 1, sort: 'name' }

  test('渡さなかったキーにデフォルト値を補う', () => {
    expect(compileUrl(undefined, '/users')(undefined, applyQueryDefaults(undefined, DEFAULTS))).toBe(
      '/users?page=1&sort=name',
    )
    expect(compileUrl(undefined, '/users/[id]')({ id: 1 }, applyQueryDefaults(undefined, DEFAULTS))).toBe(
      '/users/1?page=1&sort=name',
    )
  })

  test('渡した値がデフォルト値より優先される', () => {
    expect(compileUrl(undefined, '/users')(undefined, applyQueryDefaults({ page: 3 }, DEFAULTS))).toBe(
      '/users?page=3&sort=name',
    )
  })

  test('undefined を渡したキーはデフォルト値になり、他のキーと並べ替える', () => {
    expect(
      compileUrl(undefined, '/users')(undefined, applyQueryDefaults({ page: undefined, keyword: 'a' }, DEFAULTS)),
    ).toBe('/users?keyword=a&page=1&sort=name')
  })

  test('配列のデフォルト値はキーを繰り返し、空配列を渡すとキーは付かない', () => {
    const tags = { tags: ['a', 'b'] }
    expect(compileUrl(undefined, '/x')(undefined, applyQueryDefaults(undefined, tags))).toBe('/x?tags=a&tags=b')
    expect(compileUrl(undefined, '/x')(undefined, applyQueryDefaults({ tags: [] }, tags))).toBe('/x')
  })

  test('デフォルト値のオブジェクトを書き換えない', () => {
    const defaults = { page: 1 }
    applyQueryDefaults({ page: 2, keyword: 'a' }, defaults)
    expect(defaults).toStrictEqual({ page: 1 })
  })

  test('デフォルト値のキーが渡したキーより前に並ぶときも並べ替える', () => {
    expect(compileUrl(undefined, '/x')(undefined, applyQueryDefaults({ sort: 'x' }, { page: 1 }))).toBe(
      '/x?page=1&sort=x',
    )
  })
})
