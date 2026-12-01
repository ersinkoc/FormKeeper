/**
 * Svelte Adapter
 * Stores for Svelte integration
 * @packageDocumentation
 */

import type { Readable } from 'svelte/store'
import { createForm, type Form } from '../../create-form'
import type {
  FormOptions,
  FieldValues,
  FormState,
  ValidationRules,
} from '../../types'

/** Svelte's change check: objects and functions always count as changed. */
function safeNotEqual(a: unknown, b: unknown): boolean {
  return a != a ? b == b : a !== b || (a !== null && typeof a === 'object') || typeof a === 'function'
}

/**
 * A readable store following the Svelte store contract, equivalent to
 * `readable` from `svelte/store`. Implemented here so the adapter has no
 * runtime import of `svelte`, whose ESM-only builds cannot be `require()`d
 * from the CommonJS entry on Node versions without `require(esm)`.
 */
function readable<T>(value: T, start: (set: (value: T) => void) => () => void): Readable<T> {
  let current = value
  let stop: (() => void) | null = null
  // One entry per subscribe() call, so the same callback may subscribe twice
  const subscribers = new Set<{ run: (value: T) => void }>()

  const set = (next: T): void => {
    if (!safeNotEqual(current, next)) return
    current = next
    if (stop) for (const subscriber of [...subscribers]) subscriber.run(current)
  }

  return {
    subscribe(run) {
      const subscriber = { run }
      subscribers.add(subscriber)
      if (subscribers.size === 1) stop = start(set)
      run(current)
      return () => {
        subscribers.delete(subscriber)
        if (subscribers.size === 0 && stop) {
          stop()
          stop = null
        }
      }
    },
  }
}

/**
 * Form store value
 */
export interface FormStoreValue<TValues extends FieldValues> {
  values: TValues
  errors: any
  touched: any
  dirty: any
  isValid: boolean
  isSubmitting: boolean
  isSubmitSuccessful: boolean
  submitCount: number
}

/**
 * Form store interface
 */
export interface FormStore<TValues extends FieldValues> extends Readable<FormStoreValue<TValues>> {
  register: Form<TValues>['register']
  setValue: Form<TValues>['setValue']
  setValues: Form<TValues>['setValues']
  getValues: Form<TValues>['getValues']
  setError: Form<TValues>['setError']
  clearErrors: Form<TValues>['clearErrors']
  reset: Form<TValues>['reset']
  submit: Form<TValues>['submit']
  handleSubmit: Form<TValues>['handleSubmit']
  useFieldArray: Form<TValues>['useFieldArray']
  destroy: Form<TValues>['destroy']
  /** Underlying form instance */
  form: Form<TValues>
}

function readState<TValues extends FieldValues>(form: Form<TValues>): FormState<TValues> {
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
 * Create a form store
 * The store follows every state change of the form while it has subscribers.
 * Call `destroy()` when the form is no longer needed.
 * @param options - Form options
 * @returns Form store
 */
export function createFormStore<TValues extends FieldValues = FieldValues>(
  options: FormOptions<TValues>
): FormStore<TValues> {
  const form = createForm(options)
  const store = formState(form)

  return {
    subscribe: store.subscribe,
    register: form.register.bind(form),
    setValue: form.setValue.bind(form),
    setValues: form.setValues.bind(form),
    getValues: form.getValues.bind(form),
    setError: form.setError.bind(form),
    clearErrors: form.clearErrors.bind(form),
    reset: form.reset.bind(form),
    submit: form.submit.bind(form),
    handleSubmit: form.handleSubmit.bind(form),
    useFieldArray: form.useFieldArray.bind(form),
    destroy: form.destroy.bind(form),
    form,
  }
}

/**
 * Field store value
 */
export interface FieldStoreValue {
  value: any
  error: string | undefined
  touched: boolean
  dirty: boolean
  validating: boolean
}

/**
 * Field store interface
 */
export interface FieldStore extends Readable<FieldStoreValue> {
  register: () => any
  setValue: (value: any) => void
  setError: (error: string) => void
  clearError: () => void
  setTouched: (touched?: boolean) => void
}

function readField(form: Form<any>, name: string): FieldStoreValue {
  return {
    value: form.getValues(name as any),
    error: form.getError(name as any),
    touched: form.isTouched(name as any),
    dirty: form.isDirty(name as any),
    validating: form.isFieldValidating(name),
  }
}

/**
 * Create a field store (listens to the form only while subscribed)
 * @param form - Form instance
 * @param name - Field name
 * @param rules - Validation rules
 * @returns Field store
 */
export function fieldStore(
  form: Form<any>,
  name: string,
  rules?: ValidationRules
): FieldStore {
  const registration = form.register(name, rules)

  const store = readable<FieldStoreValue>(readField(form, name), (set) => {
    let current = readField(form, name)
    set(current)
    return form.on('state-change', () => {
      const next = readField(form, name)
      if (
        !Object.is(next.value, current.value) ||
        next.error !== current.error ||
        next.touched !== current.touched ||
        next.dirty !== current.dirty ||
        next.validating !== current.validating
      ) {
        current = next
        set(next)
      }
    })
  })

  return {
    subscribe: store.subscribe,
    register: () => registration,
    setValue: (value) => form.setValue(name as any, value),
    setError: (error) => form.setError(name as any, error),
    clearError: () => form.clearError(name as any),
    setTouched: (touched) => form.setTouched(name as any, touched),
  }
}

/**
 * Create a form state store (listens to the form only while subscribed)
 * @param form - Form instance
 * @returns Readable form state store
 */
export function formState<TValues extends FieldValues>(
  form: Form<TValues>
): Readable<FormState<TValues>> {
  return readable<FormState<TValues>>(readState(form), (set) => {
    set(readState(form))
    return form.on('state-change', (event) => {
      set(event.state as FormState<TValues>)
    })
  })
}
