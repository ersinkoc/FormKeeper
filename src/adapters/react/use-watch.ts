/**
 * React useWatch Hook
 * Watch field values for changes
 */

import { useEffect, useSyncExternalStore, useCallback, useRef } from 'react'
import { useFormContext } from './context'
import type { WatchCallback } from '../../types'

/**
 * Watch a field value
 * @param name - Field name to watch
 * @returns Current field value
 */
export function useWatch<TValue = any>(name: string): TValue

/**
 * Watch a field value with callback
 * @param name - Field name to watch
 * @param callback - Called on value change
 */
export function useWatch<TValue = any>(
  name: string,
  callback: WatchCallback<TValue>
): void

/**
 * Watch all values
 * @returns All form values
 */
export function useWatch(): any

/**
 * Watch all values with a callback `(values, prevValues)`
 */
export function useWatch(callback: WatchCallback<any>): void

/**
 * Implementation (hooks are called unconditionally)
 */
export function useWatch<TValue = any>(
  nameOrCallback?: string | WatchCallback<TValue>,
  callback?: WatchCallback<TValue>
): TValue | void {
  const form = useFormContext()

  const name = typeof nameOrCallback === 'string' ? nameOrCallback : undefined
  const cb = typeof nameOrCallback === 'function' ? nameOrCallback : callback
  const hasCallback = typeof cb === 'function'

  const cbRef = useRef(cb)
  cbRef.current = cb

  const subscribe = useCallback(
    (onStoreChange: () => void) => form.on('state-change', onStoreChange),
    [form]
  )

  // In callback mode there is nothing to render: keep the snapshot constant
  const getSnapshot = useCallback(() => {
    if (hasCallback) return undefined
    return name !== undefined ? form.getValues(name as any) : form.getValues()
  }, [form, name, hasCallback])

  const value = useSyncExternalStore(subscribe, getSnapshot, getSnapshot)

  useEffect(() => {
    if (!hasCallback) return undefined
    const listener = (next: any, prev: any) => cbRef.current?.(next, prev)
    return name !== undefined
      ? form.watch(name as any, listener)
      : form.watch(listener)
  }, [form, name, hasCallback])

  return hasCallback ? undefined : (value as TValue)
}
