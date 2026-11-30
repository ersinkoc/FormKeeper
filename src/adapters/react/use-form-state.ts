/**
 * React useFormState Hook
 * Subscribe to the form state of the form in context
 */

import { useSyncExternalStore, useCallback, useRef } from 'react'
import { useFormContext } from './context'
import { readFormState, shallowEqual } from './use-form'
import type { FormState, FieldValues } from '../../types'

/**
 * useFormState options
 */
export interface UseFormStateOptions {
  /** Only subscribe to (and return) these keys */
  select?: (keyof FormState<any>)[]
}

/**
 * Subscribe to form state
 * @param options - Options
 * @returns Form state (cached: a new object only when something changed)
 */
export function useFormState<TValues extends FieldValues = FieldValues>(
  options?: UseFormStateOptions
): FormState<TValues> {
  const form = useFormContext<TValues>()
  const selectKey = options?.select ? options.select.join(',') : ''

  const subscribe = useCallback(
    (callback: () => void) => form.on('state-change', callback),
    [form]
  )

  const cacheRef = useRef<FormState<TValues> | null>(null)

  const getSnapshot = useCallback((): FormState<TValues> => {
    const state = readFormState(form)
    let next: FormState<TValues> = state

    // Filter by selected properties if specified
    if (selectKey) {
      const filtered: Record<string, unknown> = {}
      selectKey.split(',').forEach((key) => {
        filtered[key] = state[key as keyof FormState<TValues>]
      })
      next = filtered as unknown as FormState<TValues>
    }

    if (!cacheRef.current || !shallowEqual(cacheRef.current as any, next as any)) {
      cacheRef.current = next
    }
    return cacheRef.current
  }, [form, selectKey])

  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
}
