/**
 * React useFieldArray Hook
 * Manage dynamic array fields
 */

import { useSyncExternalStore, useCallback, useMemo } from 'react'
import { useFormContext } from './context'
import type { FieldArrayReturn } from '../../types'

/**
 * Manage an array field
 * @param name - Array field name
 * @returns Array field methods and state
 */
export function useFieldArray(name: string): FieldArrayReturn<any, any> {
  const form = useFormContext()
  const arrayField = useMemo(() => form.useFieldArray(name), [form, name])

  const subscribe = useCallback(
    (callback: () => void) => form.on('state-change', callback),
    [form]
  )

  // `fields` is replaced (never mutated) on every operation, so the
  // reference itself is a correct snapshot
  const getSnapshot = useCallback(() => arrayField.fields, [arrayField])

  const fields = useSyncExternalStore(subscribe, getSnapshot, getSnapshot)

  return {
    fields,
    append: arrayField.append,
    prepend: arrayField.prepend,
    insert: arrayField.insert,
    remove: arrayField.remove,
    swap: arrayField.swap,
    move: arrayField.move,
    update: arrayField.update,
    replace: arrayField.replace,
  }
}
