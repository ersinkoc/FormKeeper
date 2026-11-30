/**
 * Deep clone utility
 * Clones plain objects, arrays, Date and RegExp. Any other object
 * (File, Blob, FileList, Map, class instances, ...) is kept by reference,
 * because copying its own enumerable keys would silently destroy it.
 */

import { isPlainObject, isUnsafeKey } from './path'

/**
 * Deep clone a value
 * @param value - Value to clone
 * @returns Cloned value
 */
export function deepClone<T>(value: T): T {
  // Handle null and primitives
  if (value === null || typeof value !== 'object') {
    return value
  }

  // Handle Date
  if (value instanceof Date) {
    return new Date(value.getTime()) as T
  }

  // Handle RegExp
  if (value instanceof RegExp) {
    return new RegExp(value.source, value.flags) as T
  }

  // Handle Array
  if (Array.isArray(value)) {
    return value.map((item) => deepClone(item)) as T
  }

  // Non-plain objects are opaque values
  if (!isPlainObject(value)) {
    return value
  }

  // Handle plain object (never copy a `__proto__` own key: assigning it
  // would change the clone's prototype)
  const cloned: Record<string, unknown> = {}
  for (const key of Object.keys(value)) {
    if (isUnsafeKey(key)) continue
    cloned[key] = deepClone((value as Record<string, unknown>)[key])
  }

  return cloned as T
}
