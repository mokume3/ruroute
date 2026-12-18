import { compileUrl } from './compile-url'
import type { Method, ParamValue, Query, RouteDef, Routes, RoutesConfig } from './types'
import { applyQueryDefaults } from './utils/apply-query-defaults'
import { collectQueryDefaults } from './utils/collect-query-defaults'

type Params = Record<string, ParamValue | readonly ParamValue[]>

interface CallArgs {
  params?: Params
  /** params shorthand */
  p?: Params
  query?: Query
  /** query shorthand */
  q?: Query
  hash?: ParamValue
  /** hash shorthand */
  h?: ParamValue
}

type UrlFn = (args?: CallArgs) => string
type RouteFn = UrlFn & { [M in Method]?: UrlFn }
type UrlBuilder = ReturnType<typeof compileUrl>

const createUrlFn = (url: UrlBuilder, queryDefaults: Query | undefined): RouteFn =>
  queryDefaults === undefined
    ? (args) => url(args?.params ?? args?.p, args?.query ?? args?.q, args?.hash ?? args?.h)
    : (args) =>
        url(args?.params ?? args?.p, applyQueryDefaults(args?.query ?? args?.q, queryDefaults), args?.hash ?? args?.h)

/* @__NO_SIDE_EFFECTS__ */
export function defineRoutes<R extends Record<string, RouteDef>, const B extends string | undefined = undefined>(
  config: RoutesConfig<R, B>,
): Routes<R, NoInfer<B>> {
  const result: Record<string, unknown> = {}
  const routes: Record<string, RouteDef> = config.routes
  for (const path in routes) {
    const def = routes[path]
    const url = compileUrl(config.baseUrl, path)
    const getDefaults = 'methods' in def ? collectQueryDefaults(def.methods.get) : undefined
    const fn = createUrlFn(url, getDefaults)
    if ('methods' in def) {
      for (const method in def.methods) {
        const defaults = method === 'get' ? getDefaults : collectQueryDefaults(def.methods[method as Method])
        // GET とデフォルト値が同じ(どちらもない)メソッドは、ルートの関数をそのまま使う
        fn[method as Method] = defaults === getDefaults ? fn : createUrlFn(url, defaults)
      }
    } else fn.get = fn
    result[path] = fn
  }
  return result as Routes<R, B>
}
