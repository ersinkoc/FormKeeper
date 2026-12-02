/**
 * State Manager Plugin
 * Manages form values, touched, dirty state
 *
 * State is updated copy-on-write: every change produces new objects along the
 * changed path, so snapshots handed out by `getValues()` / `getTouched()` /
 * `getDirty()` are never mutated afterwards and reference checks
 * (React `useSyncExternalStore`, Vue refs, Svelte stores) see every change.
 */

import {
  deepClone,
  deepGet,
  setIn,
  deepEqual,
  isPlainObject,
  isUnsafeKey,
} from '../../utils'
import { batchStateChanges, notifyStateChange } from './shared'
import type {
  Plugin,
  FieldValues,
  DeepPartial,
  SetValueOptions,
  ResetOptions,
  TouchedFields,
  DirtyFields,
} from '../../types'
import type { Kernel } from '../../kernel/kernel'

/**
 * State manager plugin API
 */
export interface StateManagerAPI<TValues extends FieldValues> {
  getValues(): TValues
  getValues<K extends string>(name: K): any
  getValue(name: string): any
  setValue(name: string, value: any, options?: SetValueOptions): void
  setValues(values: DeepPartial<TValues>, options?: SetValueOptions): void
  getTouched(): TouchedFields<TValues>
  isTouched(name: string): boolean
  setTouched(name: string, touched?: boolean): void
  /** Mark several fields as touched with a single state-change notification */
  setTouchedMany(names: string[], touched?: boolean): void
  getDirty(): DirtyFields<TValues>
  isDirty(name?: string): boolean
  getDefaultValues(): TValues
  setDefaultValues(values: TValues): void
  reset(values?: DeepPartial<TValues>, options?: ResetOptions): void
  resetField(name: string, options?: ResetOptions): void
}

/**
 * Deep-merge `partial` into `base` (plain objects are merged, everything else
 * replaces). Returns a new object; `base` is not mutated.
 */
function mergeDeep(base: any, partial: any): any {
  if (!isPlainObject(base) || !isPlainObject(partial)) {
    return deepClone(partial)
  }
  const out: Record<string, any> = { ...base }
  for (const key of Object.keys(partial)) {
    if (isUnsafeKey(key)) continue
    const value = partial[key]
    if (value === undefined) continue
    out[key] = mergeDeep(base[key], value)
  }
  return out
}

/**
 * Dirty flags for `value` compared to `defaultValue`. Plain objects and arrays
 * get a nested tree of per-field flags (so `isDirty('user.name')` keeps
 * working after `setValue('user', ...)` or an array operation); other values
 * get a single boolean.
 */
function dirtyTree(value: any, defaultValue: any): any {
  const isContainer = (v: any): boolean => isPlainObject(v) || Array.isArray(v)
  if (!isContainer(value)) return !deepEqual(value, defaultValue)

  const sameKind =
    isContainer(defaultValue) && Array.isArray(defaultValue) === Array.isArray(value)
  const out: any = Array.isArray(value) ? [] : {}
  const keys = new Set(Object.keys(value))
  if (sameKind) Object.keys(defaultValue).forEach((key) => keys.add(key))
  for (const key of keys) {
    if (isUnsafeKey(key)) continue
    out[key] = dirtyTree(
      Object.prototype.hasOwnProperty.call(value, key) ? value[key] : undefined,
      sameKind && Object.prototype.hasOwnProperty.call(defaultValue, key)
        ? defaultValue[key]
        : undefined
    )
  }
  // A difference with no leaf to flag (e.g. `{}` where nothing was): flag the container
  return !hasAnyTrue(out) && !deepEqual(value, defaultValue) ? true : out
}

function hasAnyTrue(obj: any): boolean {
  if (typeof obj === 'boolean') return obj
  if (typeof obj !== 'object' || obj === null) return false

  return Object.values(obj).some((val) => hasAnyTrue(val))
}

/**
 * Create state manager plugin
 */
export function createStateManagerPlugin<
  TValues extends FieldValues = FieldValues
>(initialValues: TValues): Plugin<TValues> {
  let values: TValues = deepClone(initialValues ?? ({} as TValues))
  let defaultValues: TValues = deepClone(initialValues ?? ({} as TValues))
  let touched: TouchedFields<TValues> = {}
  let dirty: DirtyFields<TValues> = {}
  let kernel: Kernel<TValues> | null = null

  const api: StateManagerAPI<TValues> = {
    getValues(name?: string): any {
      if (name) {
        return deepGet(values, name)
      }
      return values
    },

    getValue(name: string): any {
      return deepGet(values, name)
    },

    setValue(name: string, value: any, options?: SetValueOptions): void {
      const prevValue = deepGet(values, name)
      const nextValue = deepClone(value)

      const nextValues = setIn(values, name, nextValue)
      // Unsafe path (e.g. `__proto__.x`): ignored
      if (nextValues === values) return
      values = nextValues

      // Update dirty state (skipped with `shouldDirty: false`)
      if (options?.shouldDirty !== false) {
        const defaultValue = deepGet(defaultValues, name)
        dirty = setIn(dirty, name, dirtyTree(nextValue, defaultValue))
      }

      // Optionally mark as touched
      if (options?.shouldTouch) {
        touched = setIn(touched, name, true)
      }

      // Emit change event (the validation engine reacts to `shouldValidate`)
      kernel?.emit({
        type: 'change',
        name,
        value: nextValue,
        prevValue,
        ...(options?.shouldValidate ? { shouldValidate: true } : {}),
        timestamp: Date.now(),
      })

      notifyStateChange(kernel)
    },

    setValues(newValues: DeepPartial<TValues>, options?: SetValueOptions): void {
      // Deep-merge: nested plain objects are merged field by field, so a
      // partial object never drops sibling values.
      const apply = (prefix: string, partial: Record<string, any>): void => {
        for (const key of Object.keys(partial)) {
          if (isUnsafeKey(key)) continue
          const value = partial[key]
          if (value === undefined) continue
          const path = prefix ? `${prefix}.${key}` : key
          if (isPlainObject(value) && isPlainObject(deepGet(values, path))) {
            apply(path, value)
          } else {
            api.setValue(path, value, options)
          }
        }
      }

      if (!isPlainObject(newValues)) return
      batchStateChanges(kernel, () => apply('', newValues as Record<string, any>))
    },

    getTouched(): TouchedFields<TValues> {
      return touched
    },

    isTouched(name: string): boolean {
      return deepGet(touched, name) === true
    },

    setTouched(name: string, value = true): void {
      const next = setIn(touched, name, value)
      if (next === touched) return
      touched = next
      notifyStateChange(kernel)
    },

    setTouchedMany(names: string[], value = true): void {
      batchStateChanges(kernel, () => {
        names.forEach((name) => api.setTouched(name, value))
      })
    },

    getDirty(): DirtyFields<TValues> {
      return dirty
    },

    isDirty(name?: string): boolean {
      if (!name) {
        // Check if ANY field is dirty
        return hasAnyTrue(dirty)
      }

      return hasAnyTrue(deepGet(dirty, name))
    },

    getDefaultValues(): TValues {
      return defaultValues
    },

    setDefaultValues(newDefaultValues: TValues): void {
      defaultValues = deepClone(newDefaultValues)
    },

    reset(newValues?: DeepPartial<TValues>, options?: ResetOptions): void {
      const partial = newValues
        ? kernel
          ? kernel.pipeHook('beforeReset', newValues)
          : newValues
        : undefined

      // Determine what values to reset to (deep merge over the defaults)
      const resetValues: TValues = partial
        ? mergeDeep(defaultValues, partial)
        : defaultValues

      batchStateChanges(kernel, () => {
        // Reset values
        if (!options?.keepValues) {
          values = deepClone(resetValues)
        }

        // Reset touched
        if (!options?.keepTouched) {
          touched = {}
        }

        // Reset dirty
        if (!options?.keepDirty) {
          dirty = {}
        }

        // Update default values if provided
        if (partial && !options?.keepDefaultValues) {
          defaultValues = deepClone(resetValues)
        }

        // Emit reset event (other core plugins clear errors / submit state /
        // field arrays in response)
        kernel?.emit({
          type: 'reset',
          values,
          ...(options ? { options } : {}),
          timestamp: Date.now(),
        })

        kernel?.callHook('afterReset')
        notifyStateChange(kernel)
      })
    },

    resetField(name: string, options?: ResetOptions): void {
      const defaultValue = deepClone(deepGet(defaultValues, name))

      batchStateChanges(kernel, () => {
        // Reset value
        if (!options?.keepValues) {
          values = setIn(values, name, defaultValue)
        }

        // Reset touched
        if (!options?.keepTouched) {
          touched = setIn(touched, name, false)
        }

        // Reset dirty
        if (!options?.keepDirty) {
          dirty = setIn(dirty, name, false)
        }

        kernel?.emit({
          type: 'reset',
          name,
          values,
          ...(options ? { options } : {}),
          timestamp: Date.now(),
        })

        notifyStateChange(kernel)
      })
    },
  }

  return {
    name: 'state-manager',
    version: '1.0.0',
    type: 'core',

    install(k: Kernel<TValues>) {
      kernel = k
    },

    uninstall() {
      kernel = null
    },

    api: api as any,
  }
}
