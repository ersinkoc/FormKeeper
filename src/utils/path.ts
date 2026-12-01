/**
 * Path utilities for nested object access
 * Supports dot notation (user.profile.name) and bracket notation (items[0].name)
 *
 * All helpers only walk *own* properties and refuse the `__proto__` segment,
 * so field names can never reach or modify `Object.prototype`.
 */

const hasOwn = (obj: object, key: string): boolean =>
  Object.prototype.hasOwnProperty.call(obj, key)

/**
 * Whether a path segment must never be read or written.
 * Only `__proto__` is dangerous on its own: `constructor` / `prototype`
 * are harmless because we never descend into inherited properties.
 */
export function isUnsafeKey(key: string): boolean {
  return key === '__proto__'
}

/**
 * Whether a value is a plain object (`{}` / `Object.create(null)`),
 * as opposed to arrays, class instances, Files, Dates, Maps, ...
 */
export function isPlainObject(value: unknown): value is Record<string, any> {
  if (value === null || typeof value !== 'object') return false
  const proto = Object.getPrototypeOf(value)
  return proto === Object.prototype || proto === null
}

/**
 * Parse a path string into an array of keys
 * @param path - Path string (e.g., 'user.profile.name' or 'items[0].name')
 * @returns Array of keys
 */
export function parsePath(path: string): string[] {
  if (!path) return []

  // Convert bracket notation to dot notation: items[0] -> items.0
  const normalized = path.replace(/\[(\d+)\]/g, '.$1')

  // Split by dots and filter empty strings
  return normalized.split('.').filter(Boolean)
}

/**
 * Normalize a path to dot notation (`items[0].name` -> `items.0.name`)
 */
export function normalizePath(path: string): string {
  return parsePath(path).join('.')
}

/**
 * Whether one path equals, contains or is contained by the other
 * (`user` and `user.name` are related, `user` and `username` are not).
 */
export function isPathRelated(a: string, b: string): boolean {
  const pa = parsePath(a)
  const pb = parsePath(b)
  const n = Math.min(pa.length, pb.length)
  for (let i = 0; i < n; i++) {
    if (pa[i] !== pb[i]) return false
  }
  return true
}

/**
 * Get a value from an object using a path string
 * @param obj - Object to get value from
 * @param path - Path string (e.g., 'user.profile.name')
 * @returns Value at path, or undefined if not found
 */
export function deepGet(obj: any, path: string): any {
  if (!path) return obj
  if (obj === null || obj === undefined) return undefined

  const keys = parsePath(path)
  let result = obj

  for (const key of keys) {
    if (result === null || result === undefined || typeof result !== 'object') {
      return undefined
    }
    if (isUnsafeKey(key) || !hasOwn(result, key)) {
      return undefined
    }
    result = result[key]
  }

  return result
}

/**
 * Set a value in an object using a path string (mutates `obj`).
 * Creates intermediate objects/arrays as needed.
 * Paths containing `__proto__` are ignored.
 * @param obj - Object to set value in (mutated)
 * @param path - Path string (e.g., 'user.profile.name')
 * @param value - Value to set
 */
export function deepSet(obj: any, path: string, value: any): void {
  if (!path) return
  if (obj === null || obj === undefined) return

  const keys = parsePath(path)
  if (keys.length === 0 || keys.some(isUnsafeKey)) return

  let current = obj

  // Navigate to parent of target
  for (let i = 0; i < keys.length - 1; i++) {
    const key = keys[i]!
    const nextKey = keys[i + 1]!

    // Create intermediate object or array if missing or not an own object
    if (
      !hasOwn(current, key) ||
      current[key] === null ||
      typeof current[key] !== 'object'
    ) {
      // Check if next key is a number to decide between array or object
      current[key] = /^\d+$/.test(nextKey) ? [] : {}
    }

    current = current[key]
  }

  // Set the final value
  const lastKey = keys[keys.length - 1]!
  current[lastKey] = value
}

/**
 * Immutable set: returns a copy of `obj` where only the containers along
 * `path` are shallow-copied and the leaf is replaced by `value`.
 * Paths containing `__proto__` return `obj` unchanged.
 * @param obj - Source object (not mutated)
 * @param path - Path string
 * @param value - Value to set
 * @param numericAsArray - Create arrays for missing containers followed by a numeric key
 */
export function setIn<T>(obj: T, path: string, value: any, numericAsArray = true): T {
  const keys = parsePath(path)
  if (keys.length === 0 || keys.some(isUnsafeKey)) return obj

  const write = (container: any, index: number): any => {
    const key = keys[index]!
    let copy: any
    if (Array.isArray(container)) {
      copy = container.slice()
    } else if (container !== null && typeof container === 'object') {
      copy = { ...container }
    } else {
      copy = numericAsArray && /^\d+$/.test(key) ? [] : {}
    }

    if (index === keys.length - 1) {
      copy[key] = value
    } else {
      const child = hasOwn(copy, key) ? copy[key] : undefined
      copy[key] = write(
        child !== null && typeof child === 'object' ? child : undefined,
        index + 1
      )
    }
    return copy
  }

  const root: any = obj !== null && typeof obj === 'object' ? obj : {}
  return write(root, 0)
}

/**
 * Immutable delete: returns a copy of `obj` without the leaf at `path`.
 * Parent objects that become empty are removed as well.
 * Returns `obj` itself when nothing was there.
 */
export function unsetIn<T>(obj: T, path: string): T {
  const keys = parsePath(path)
  if (keys.length === 0 || keys.some(isUnsafeKey)) return obj

  const remove = (container: any, index: number): any => {
    if (container === null || typeof container !== 'object') return container
    const key = keys[index]!
    if (!hasOwn(container, key)) return container

    // Below the last key, the child is updated in place of being removed
    if (index !== keys.length - 1) {
      const child = container[key]
      const nextChild = remove(child, index + 1)
      if (nextChild === child) return container
      if (!isEmptyContainer(nextChild)) {
        const copy = Array.isArray(container) ? container.slice() : { ...container }
        copy[key] = nextChild
        return copy
      }
    }

    if (Array.isArray(container)) {
      const copy = container.slice()
      // eslint-disable-next-line @typescript-eslint/no-array-delete -- leaves a hole: later items keep their indices
      delete copy[Number(key)]
      return copy
    }
    const copy = { ...container }
    delete copy[key]
    return copy
  }

  return remove(obj, 0)
}

function isEmptyContainer(value: any): boolean {
  if (value === null || typeof value !== 'object') return false
  if (Array.isArray(value)) return value.every((v) => v === undefined)
  return isPlainObject(value) && Object.keys(value).length === 0
}

/**
 * Flatten a nested object into `path -> leaf` pairs.
 * Plain objects and arrays are walked; everything else is a leaf.
 * Keys that already contain dots are kept as part of the path.
 */
export function flattenPaths(obj: any, prefix = ''): Array<[string, any]> {
  const out: Array<[string, any]> = []
  if (obj === null || typeof obj !== 'object') return out

  for (const key of Object.keys(obj)) {
    if (isUnsafeKey(key)) continue
    const value = obj[key]
    const path = prefix ? `${prefix}.${key}` : key
    if ((isPlainObject(value) || Array.isArray(value)) && value !== null) {
      out.push(...flattenPaths(value, path))
    } else if (value !== undefined) {
      out.push([path, value])
    }
  }
  return out
}
