/**
 * React useForm Hook
 * Main hook for creating and using a form in React
 */

import { useRef, useEffect, useSyncExternalStore, useCallback } from 'react'
import { createForm, type Form } from '../../create-form'
import type {
  FormOptions,
  FieldValues,
  FormState,
} from '../../types'

/**
 * useForm options
 */
export type UseFormOptions<TValues extends FieldValues> = FormOptions<TValues>

/**
 * useForm return type
 */
export interface UseFormReturn<TValues extends FieldValues> extends Form<TValues> {
  formState: FormState<TValues>
}

/**
 * Read the full form state from a form instance
 * @internal
 */
export function readFormState<TValues extends FieldValues>(
  form: Form<TValues>
): FormState<TValues> {
  return {
    values: form.getValues(),
    errors: form.getErrors(),
    touched: form.getTouched(),
    dirty: form.getDirty(),
    isValid: form.isValid(),
    isSubmitting: form.isSubmitting(),
    isSubmitSuccessful: form.isSubmitSuccessful(),
    submitCount: form.getSubmitCount(),
  }
}

/**
 * Shallow comparison of two state objects (the core updates state
 * copy-on-write, so reference equality per key is exact)
 * @internal
 */
export function shallowEqual(a: Record<string, unknown>, b: Record<string, unknown>): boolean {
  const keys = Object.keys(a)
  if (keys.length !== Object.keys(b).length) return false
  return keys.every((key) => Object.is(a[key], b[key]))
}

/**
 * Create and manage a form instance in React
 * @param options - Form options
 * @returns Form instance with reactive state
 */
export function useForm<TValues extends FieldValues = FieldValues>(
  options: UseFormOptions<TValues>
): UseFormReturn<TValues> {
  // Always call the latest callbacks (avoid stale closures over props/state)
  const optionsRef = useRef(options)
  optionsRef.current = options

  // Create form instance once
  const formRef = useRef<Form<TValues>>()

  if (!formRef.current) {
    const initial = options
    formRef.current = createForm<TValues>({
      ...initial,
      onSubmit: (values) => optionsRef.current.onSubmit(values),
      onError: initial.onError
        ? (errors) => optionsRef.current.onError?.(errors)
        : undefined,
      validate: initial.validate
        ? (values) => optionsRef.current.validate?.(values)
        : undefined,
    })
  }

  const form = formRef.current

  // Cache the snapshot to prevent unnecessary re-renders
  const snapshotRef = useRef<FormState<TValues> | null>(null)
  // Bumped on wizard step changes: they change no form state, but components
  // reading the wizard API during render must re-render
  const stepVersionRef = useRef(0)
  const snapshotStepVersionRef = useRef(0)

  const subscribe = useCallback(
    (callback: () => void) => {
      const offState = form.on('state-change', callback)
      const offStep = form.on('step-change', () => {
        stepVersionRef.current++
        callback()
      })
      return () => {
        offState()
        offStep()
      }
    },
    [form]
  )

  const getSnapshot = useCallback((): FormState<TValues> => {
    const next = readFormState(form)
    if (
      !snapshotRef.current ||
      snapshotStepVersionRef.current !== stepVersionRef.current ||
      !shallowEqual(snapshotRef.current as any, next as any)
    ) {
      snapshotRef.current = next
      snapshotStepVersionRef.current = stepVersionRef.current
    }
    return snapshotRef.current
  }, [form])

  const formState = useSyncExternalStore(subscribe, getSnapshot, getSnapshot)

  // Create a stable returnValue reference
  const returnValueRef = useRef<UseFormReturn<TValues> | null>(null)

  if (!returnValueRef.current) {
    returnValueRef.current = {
      ...form,
      formState,
    } as UseFormReturn<TValues>
  }

  // Update formState on the existing object
  returnValueRef.current.formState = formState

  // Destroy on unmount. The destroy is deferred to a microtask so that
  // StrictMode's simulated unmount/remount does not kill the form.
  const mountedRef = useRef(0)
  useEffect(() => {
    const mounts = mountedRef
    mounts.current++
    return () => {
      mounts.current--
      queueMicrotask(() => {
        if (mounts.current === 0) form.destroy()
      })
    }
  }, [form])

  return returnValueRef.current
}
