import type { ParamValue, QueryValue } from './types'

type UrlBuilder = (
  params?: Record<string, ParamValue | readonly ParamValue[]>,
  query?: Record<string, QueryValue>,
  hash?: ParamValue,
) => string

const PARAM = /\/\[\[?\.\.\.([^\]]+)\]\]?|\[([^\]]+)\]/
/** Matches any character that encodeURIComponent would change. */
const UNSAFE_COMPONENT = /[^\w.~!*'()-]/

// ID やスラッグの大半は変換が要らないので、その場合は encodeURIComponent の呼び出しを省く。
// test は値を自分で文字列化する(String() と同じ結果)
const encodeComponent = (value: ParamValue) =>
  UNSAFE_COMPONENT.test(value as string) ? encodeURIComponent(value) : value

/** Prepares the base URL and path, then returns a URL builder. Does not validate values. */
export function compileUrl(baseUrl: string | undefined, path: string): UrlBuilder {
  const base = baseUrl?.endsWith('/') && path[0] === '/' ? baseUrl.slice(0, -1) : (baseUrl ?? '')

  if (!path.includes('[')) {
    const url = base + path
    return (_params, query, hash) => url + stringifyQuery(query) + stringifyHash(hash)
  }

  // パスの分割は最初の呼び出しまで遅らせる(ルート定義を軽くするため)。
  // [静的, 可変長名, 通常名, 静的, …, 静的](どちらか一方だけが入る)。baseUrl の [ ] は分割しない
  let parts: string[] | undefined
  return (params, query, hash) => {
    if (parts === undefined) {
      parts = path.split(PARAM)
      parts[0] = base + parts[0]
    }
    let url = parts[0]
    for (let i = 1; i < parts.length; ) {
      const variadicName = parts[i++]
      const name = parts[i++]
      if (variadicName === undefined) {
        url += encodeComponent(params?.[name] as ParamValue)
      } else {
        const items = params?.[variadicName]
        if (Array.isArray(items) && items.length) for (const item of items) url += `/${encodeComponent(item)}`
        // 消した / が :// の 2 つ目なら戻す(myapp:// を myapp:/ にしない)
        else if (url.endsWith(':/')) url += '/'
      }
      url += parts[i++]
    }
    if (url === '') url = '/'
    return url + stringifyQuery(query) + stringifyHash(hash)
  }
}

function stringifyQuery(query: Record<string, QueryValue> | undefined) {
  if (query == null) return ''
  let search: URLSearchParams | undefined
  let needsSort = false
  for (const key in query) {
    const value = query[key]
    if (value === undefined) continue
    if (search) needsSort = true
    else search = new URLSearchParams()
    if (Array.isArray(value)) {
      // append は値を自分で文字列化する(String() と同じ結果)
      for (const item of value) search.append(key, item as string)
    } else {
      search.append(key, value as string)
    }
  }
  if (!search) return ''
  // キー順を揃えて同じクエリなら同じ URL にする(型の返り値もキー順)。sort は安定なので配列の順は保たれる
  if (needsSort) search.sort()
  const searchString = search.toString()
  // URLSearchParams は空白を + にする。+ という文字自体は %2B になるので置き換えてよい
  return searchString && `?${searchString.replaceAll('+', '%20')}`
}

const stringifyHash = (hash: ParamValue | undefined) => (hash == null || hash === '' ? '' : `#${encodeComponent(hash)}`)
