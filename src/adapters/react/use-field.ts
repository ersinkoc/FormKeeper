/**
 * React useField Hook
 * Subscribe to a specific field's state
 */

import { useEffect, useSyncExternalStore, useCallback, useRef } from 'react'
import { useFormContext } from './context'
import type { Form } from '../../create-form'
import type { StateManagerAPI } from '../../plugins/core/state-manager'
import { setIn } from '../../utils/path'
import type { FieldRegistration, ValidationRules } from '../../types'

/**
 * Register a field-level default value: when the field has no value yet, the
 * default becomes both its value and its default (so it is submitted, is not
 * dirty, and `reset()` restores it).
 * @internal
 */
export function applyFieldDefault(form: Form<any>, name: string, defaultValue: unknown): void {
  if (defaultValue === undefined || form.getValues(name as any) !== undefined) return
  const stateManager = form.getPlugin<StateManagerAPI<any>>('state-manager')
  if (stateManager) {
    stateManager.setDefaultValues(setIn(stateManager.getDefaultValues(), name, defaultValue))
  }
  form.setValue(name as any, defaultValue, { shouldDirty: false })
}

/** Per form: names whose `shouldUnregister` unregistration waits for the end of the commit */
const pendingUnregisters = new WeakMap<Form<any>, Set<string>>()

/**
 * useField options
 */
export interface UseFieldOptions extends ValidationRules {
  defaultValue?: any
}

/**
 * useField return type
 */
export interface UseFieldReturn {
  register: () => FieldRegistration
  value: any
  error: string | undefined
  touched: boolean
  dirty: boolean
  validating: boolean
  invalid: boolean
  setValue: (value: any) => void
  setError: (error: string) => void
  clearError: () => void
  setTouched: (touched?: boolean) => void
}

interface FieldSnapshot {
  value: any
  error: string | undefined
  touched: boolean
  dirty: boolean
  validating: boolean
}

/**
 * Subscribe to a field's state
 * @param name - Field name
 * @param options - Field options with validation rules
 * @returns Field state and methods
 */
export function useField(name: string, options?: UseFieldOptions): UseFieldReturn {
  const form = useFormContext()

  // Always register with the latest rules
  const optionsRef = useRef(options)
  optionsRef.current = options

  // Register field on mount, unregister on unmount (with shouldUnregister)
  useEffect(() => {
    pendingUnregisters.get(form)?.delete(name)
    form.register(name, optionsRef.current)
    applyFieldDefault(form, name, optionsRef.current?.defaultValue)

    return () => {
      if (!form.getOptions().shouldUnregister) return
      // Deferred to the end of the commit: StrictMode's simulated unmount, and
      // rows of a reordered field array handing their names to each other,
      // register the name again right away (React 18 does not attach the
      // element ref again, so unregistering would lose it).
      let pending = pendingUnregisters.get(form)
      if (!pending) {
        pending = new Set()
        pendingUnregisters.set(form, pending)
      }
      pending.add(name)
      const names = pending
      queueMicrotask(() => {
        if (names.delete(name)) form.unregister(name)
      })
    }
  }, [form, name])

  // Every state change notifies; the cached snapshot below keeps this
  // component from re-rendering unless its own field changed.
  const subscribe = useCallback((callback: () => void) => form.on('state-change', callback), [form])

  const snapshotRef = useRef<FieldSnapshot | null>(null)

  const getSnapshot = useCallback((): FieldSnapshot => {
    const next: FieldSnapshot = {
      value: form.getValues(name as any),
      error: form.getError(name as any),
      touched: form.isTouched(name as any),
      dirty: form.isDirty(name as any),
      validating: form.isFieldValidating(name),
    }

    const current = snapshotRef.current
    if (
      !current ||
      !Object.is(current.value, next.value) ||
      current.error !== next.error ||
      current.touched !== next.touched ||
      current.dirty !== next.dirty ||
      current.validating !== next.validating
    ) {
      snapshotRef.current = next
    }
    return snapshotRef.current!
  }, [form, name])

  const fieldState = useSyncExternalStore(subscribe, getSnapshot, getSnapshot)

  return {
    register: () => form.register(name, optionsRef.current),
    // Before the mount effect has stored it, show the field's defaultValue
    value: fieldState.value === undefined ? options?.defaultValue : fieldState.value,
    error: fieldState.error,
    touched: fieldState.touched,
    dirty: fieldState.dirty,
    validating: fieldState.validating,
    invalid: !!fieldState.error,
    setValue: (value) => form.setValue(name as any, value),
    setError: (error) => form.setError(name as any, error),
    clearError: () => form.clearError(name as any),
    setTouched: (touched) => form.setTouched(name as any, touched),
  }
}
