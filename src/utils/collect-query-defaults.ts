import type { Empty, MethodDef, Query } from '../types'

/** The default values of a method's query definition, or undefined when it has none. */
export const collectQueryDefaults = (method: MethodDef | Empty | undefined): Query | undefined => {
  let defaults: Query | undefined
  const query = method?.query
  for (const key in query) {
    const value = query[key].default
    if (value !== undefined) {
      defaults ??= {}
      defaults[key] = value
    }
  }
  return defaults
}
