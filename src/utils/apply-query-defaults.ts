import type { Query } from '../types'

/** Returns the query with its undefined or missing keys taken from the defaults. */
export const applyQueryDefaults = (query: Query | undefined, defaults: Query): Query => {
  // stringifyQuery の for...in は継承したキーも回すので、デフォルトを複製せずプロトタイプにする。
  // 複製するより速く、コードも小さい
  const merged: Query = Object.create(defaults)
  for (const key in query) if (query[key] !== undefined) merged[key] = query[key]
  return merged
}
