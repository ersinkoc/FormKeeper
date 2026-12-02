/**
 * Array Fields Plugin
 * Manages dynamic array field operations
 *
 * Every operation keeps four things aligned: the array value, the `fields`
 * list (stable ids for rendering keys), per-item errors / touched flags, and
 * the field registrations of removed items (which would otherwise keep
 * failing validation for values that no longer exist).
 */

import {
  generateId,
  deepGet,
  parsePath,
  isPathRelated,
  isPlainObject,
  flattenPaths,
} from '../../utils'
import { batchStateChanges } from './shared'
import type {
  Plugin,
  FieldValues,
  FieldArrayReturn,
  FieldArrayItem,
  FieldArrayOptions,
  Unsubscribe,
} from '../../types'
import type { Kernel } from '../../kernel/kernel'
import type { StateManagerAPI } from './state-manager'
import type { ValidationEngineAPI } from './validation-engine'
import type { FieldRegistryAPI } from './field-registry'

interface FieldArrayState {
  fields: FieldArrayItem[]
}

/**
 * Array fields plugin API
 */
export interface ArrayFieldsAPI {
  useFieldArray(name: string): FieldArrayReturn<any, any>
}

/** Old index for each new position (`null` = newly added item) */
type IndexMap = Array<number | null>

function toField(item: any, id: string): FieldArrayItem {
  if (isPlainObject(item)) {
    const field: FieldArrayItem = { id, ...item }
    if (field.id === undefined || field.id === null) field.id = id
    return field
  }
  return { id, value: item }
}

/**
 * Create array fields plugin
 */
export function createArrayFieldsPlugin<
  TValues extends FieldValues = FieldValues,
>(): Plugin<TValues> {
  const arrays = new Map<string, FieldArrayState>()
  const subscriptions: Unsubscribe[] = []
  let kernel: Kernel<TValues> | null = null
  let stateManager: StateManagerAPI<TValues> | null = null
  let applying = 0

  const validation = () => kernel?.getPlugin<ValidationEngineAPI<TValues>>('validation-engine')
  const registry = () => kernel?.getPlugin<FieldRegistryAPI>('field-registry')

  const api: ArrayFieldsAPI = {
    useFieldArray(name: string): FieldArrayReturn<any, any> {
      if (!arrays.has(name)) {
        initializeArray(name)
      }

      return {
        get fields() {
          return arrays.get(name)?.fields ?? []
        },
        append: (value, options) => append(name, value, options),
        prepend: (value, options) => prepend(name, value, options),
        insert: (index, value, options) => insert(name, index, value, options),
        remove: (index) => remove(name, index),
        swap: (indexA, indexB) => swap(name, indexA, indexB),
        move: (from, to) => move(name, from, to),
        update: (index, value) => update(name, index, value),
        replace: (values) => replace(name, values),
      }
    },
  }

  function currentArray(name: string): any[] {
    const value = stateManager?.getValue(name)
    return Array.isArray(value) ? value : []
  }

  function initializeArray(name: string): void {
    arrays.set(name, {
      fields: currentArray(name).map((item) => toField(item, generateId())),
    })
  }

  function getState(name: string): FieldArrayState {
    if (!arrays.has(name)) initializeArray(name)
    return arrays.get(name)!
  }

  /**
   * Rebuild `fields` from the current value (after reset / external setValue)
   */
  function resync(name: string, regenerateIds: boolean): void {
    const state = arrays.get(name)
    if (!state) return
    const prev = state.fields
    state.fields = currentArray(name).map((item, i) =>
      toField(item, !regenerateIds && prev[i] ? prev[i].id : generateId())
    )
  }

  /**
   * Re-key per-item errors and touched flags to follow the items
   */
  function realign(name: string, map: IndexMap): void {
    const reorder = (subtree: any): any[] | undefined => {
      if (subtree === null || typeof subtree !== 'object') return undefined
      const out: any[] = []
      let any = false
      map.forEach((oldIndex, newIndex) => {
        if (oldIndex === null) return
        const entry = subtree[oldIndex]
        if (entry !== undefined) {
          out[newIndex] = entry
          any = true
        }
      })
      return any ? out : undefined
    }

    const engine = validation()
    if (engine) {
      const errorTree = deepGet(engine.getErrors(), name)
      if (errorTree !== null && typeof errorTree === 'object') {
        const next = reorder(errorTree)
        engine.clearError(name)
        if (next) {
          for (const [path, message] of flattenPaths(next, name)) {
            engine.setError(path, message)
          }
        }
      }
    }

    const touchedTree = deepGet(stateManager?.getTouched(), name)
    if (touchedTree !== null && typeof touchedTree === 'object') {
      stateManager?.setTouched(name, (reorder(touchedTree) ?? []) as any)
    }
  }

  /**
   * Unregister fields of items that no longer exist (index >= length)
   */
  function dropStaleRegistrations(name: string, length: number): void {
    const reg = registry()
    if (!reg) return
    const base = parsePath(name)
    for (const registered of reg.getRegisteredNames()) {
      const keys = parsePath(registered)
      if (keys.length <= base.length) continue
      if (!base.every((key, i) => keys[i] === key)) continue
      const index = keys[base.length]!
      if (/^\d+$/.test(index) && Number(index) >= length) {
        reg.unregister(registered)
      }
    }
  }

  function apply(name: string, newArray: any[], fields: FieldArrayItem[], map: IndexMap): void {
    const state = getState(name)
    batchStateChanges(kernel, () => {
      applying++
      try {
        state.fields = fields
        stateManager?.setValue(name, newArray)
      } finally {
        applying--
      }
      realign(name, map)
      dropStaleRegistrations(name, newArray.length)
    })
  }

  function focusItem(name: string, index: number, options?: FieldArrayOptions): void {
    if (!options?.shouldFocus) return
    const target = options.focusName ?? `${name}.${options.focusIndex ?? index}`
    // Inputs of a new item usually mount after this call (e.g. React render)
    setTimeout(() => {
      const reg = registry()
      if (!reg) return
      const candidates = [
        target,
        ...reg.getRegisteredNames().filter((n) => isPathRelated(n, target)),
      ]
      for (const candidate of candidates) {
        const element = reg.getRef(candidate)
        if (element && typeof element.focus === 'function') {
          element.focus()
          return
        }
      }
    }, 0)
  }

  const identity = (length: number): IndexMap => Array.from({ length }, (_, i) => i)

  function append(name: string, value: any, options?: FieldArrayOptions): void {
    const array = currentArray(name)
    const state = getState(name)
    apply(
      name,
      [...array, value],
      [...state.fields, toField(value, generateId())],
      [...identity(array.length), null]
    )
    focusItem(name, array.length, options)
  }

  function prepend(name: string, value: any, options?: FieldArrayOptions): void {
    const array = currentArray(name)
    const state = getState(name)
    apply(
      name,
      [value, ...array],
      [toField(value, generateId()), ...state.fields],
      [null, ...identity(array.length)]
    )
    focusItem(name, 0, options)
  }

  function insert(name: string, index: number, value: any, options?: FieldArrayOptions): void {
    const array = currentArray(name)
    const state = getState(name)
    const at = Math.max(0, Math.min(index, array.length))
    const newArray = [...array]
    newArray.splice(at, 0, value)
    const fields = [...state.fields]
    fields.splice(at, 0, toField(value, generateId()))
    const map: IndexMap = identity(array.length)
    map.splice(at, 0, null)
    apply(name, newArray, fields, map)
    focusItem(name, at, options)
  }

  function remove(name: string, index?: number | number[]): void {
    const array = currentArray(name)
    const state = getState(name)
    // remove() without an index removes every item
    const indices =
      index === undefined ? identity(array.length) : Array.isArray(index) ? index : [index]
    const keep = (_: unknown, i: number) => !indices.includes(i)
    apply(name, array.filter(keep), state.fields.filter(keep), identity(array.length).filter(keep))
  }

  function swap(name: string, indexA: number, indexB: number): void {
    const array = currentArray(name)
    if (!inRange(indexA, array.length) || !inRange(indexB, array.length)) return
    const state = getState(name)
    const swapIn = <T>(list: T[]): T[] => {
      const copy = [...list]
      ;[copy[indexA], copy[indexB]] = [copy[indexB]!, copy[indexA]!]
      return copy
    }
    apply(name, swapIn(array), swapIn(state.fields), swapIn(identity(array.length)))
  }

  function move(name: string, from: number, to: number): void {
    const array = currentArray(name)
    if (!inRange(from, array.length)) return
    const state = getState(name)
    const target = Math.max(0, Math.min(to, array.length - 1))
    const moveIn = <T>(list: T[]): T[] => {
      const copy = [...list]
      const [item] = copy.splice(from, 1)
      copy.splice(target, 0, item!)
      return copy
    }
    apply(name, moveIn(array), moveIn(state.fields), moveIn(identity(array.length)))
  }

  function update(name: string, index: number, value: any): void {
    const array = currentArray(name)
    if (!inRange(index, array.length)) return
    const state = getState(name)
    const newArray = [...array]
    newArray[index] = value
    const fields = [...state.fields]
    // Preserve the id so the item is not re-mounted
    fields[index] = toField(value, fields[index]?.id ?? generateId())
    apply(name, newArray, fields, identity(array.length))
  }

  function replace(name: string, values: any[]): void {
    const list = Array.isArray(values) ? values : []
    apply(
      name,
      [...list],
      list.map((value) => toField(value, generateId())),
      list.map(() => null)
    )
  }

  function inRange(index: number, length: number): boolean {
    return Number.isInteger(index) && index >= 0 && index < length
  }

  return {
    name: 'array-fields',
    version: '1.0.0',
    type: 'core',

    install(k: Kernel<TValues>) {
      kernel = k
      stateManager = kernel.getPlugin<StateManagerAPI<TValues>>('state-manager') ?? null

      // Keep `fields` aligned when the array is changed from outside
      subscriptions.push(
        kernel.on('change', (event) => {
          if (applying > 0) return
          for (const name of Array.from(arrays.keys())) {
            // Only a change of the array itself (or an ancestor) changes the item list
            if (
              isPathRelated(name, event.name) &&
              parsePath(event.name).length <= parsePath(name).length
            ) {
              resync(name, false)
            }
          }
        }),
        kernel.on('reset', (event) => {
          for (const name of Array.from(arrays.keys())) {
            if (!event.name || isPathRelated(name, event.name)) {
              resync(name, true)
            }
          }
        })
      )
    },

    uninstall() {
      subscriptions.splice(0).forEach((unsubscribe) => unsubscribe())
      arrays.clear()
      kernel = null
      stateManager = null
    },

    api: api as any,
  }
}
