import { expect, test } from 'vitest'
import * as type from '../src/type'

test('type.empty は kind を持つ', () => {
  expect(type.empty).toStrictEqual({ kind: 'empty' })
})

test('スキーマは実行時に同じ値を返す(型だけの情報)', () => {
  const schemas = [
    type.string,
    type.number,
    type.boolean,
    type.literal(['a', 1]),
    type.union([type.string, type.number]),
    type.custom<string>(),
    type.array(type.string),
    type.optional(type.string),
  ]
  for (const s of schemas) expect(s).toBe(type.string)
})

test('type.route() は type.empty と同じ', () => {
  expect(type.route()).toBe(type.empty)
})

test('type.route(methods) はメソッド定義を保持する', () => {
  const methods = { get: type.empty, post: { query: { a: type.string } } }
  expect(type.route(methods)).toStrictEqual({ kind: 'route', methods })
})

test('type.withDefault はデフォルト値を持つ', () => {
  expect(type.withDefault(type.number, 1)).toStrictEqual({ default: 1 })
  expect(type.withDefault(type.array(type.string), ['a', 'b'])).toStrictEqual({ default: ['a', 'b'] })
})
