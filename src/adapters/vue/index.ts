/**
 * Vue Adapter
 * Composables for Vue 3 integration
 *
 * State is exposed as (shallow) refs that are replaced on every
 * `state-change` event of the form. All subscriptions are removed when the
 * calling component / effect scope is disposed. The form context uses
 * Vue's provide/inject (no global state, so it is safe for SSR).
 * @packageDocumentation
 */

import {
  computed,
  shallowRef,
  provide,
  inject,
  getCurrentScope,
  getCurrentInstance,
  onScopeDispose,
  type InjectionKey,
  type Ref,
  type ComputedRef,
} from 'vue'
import { createForm, type Form } from '../../create-form'
import type {
  FormOptions,
  FieldValues,
  ValidationRules,
  FormState,
  FieldArrayItem,
  FieldArrayOptions,
  WatchCallback,
  Unsubscribe,
} from '../../types'

/**
 * Injection key of the form context
 */
export const FORM_CONTEXT_KEY: InjectionKey<Form<any>> = Symbol('formkeeper-form')

// Forms created/provided by a component, so composables called later in the
// same `setup()` find them (Vue's inject() only sees ancestors' provides)
const ownForms = new WeakMap<object, Form<any>>()

function attachToComponent(form: Form<any>): void {
  const instance = getCurrentInstance()
  if (!instance) return
  ownForms.set(instance, form)
  provide(FORM_CONTEXT_KEY, form)
}

function onDispose(fn: () => void): void {
  if (getCurrentScope()) onScopeDispose(fn)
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
 * useForm composable
 * Creates a form and exposes its state as refs. The form is destroyed when
 * the calling component (or effect scope) is disposed.
 * @param options - Form options
 * @returns Form methods and reactive state
 */
export function useForm<TValues extends FieldValues = FieldValues>(
  options: FormOptions<TValues>
) {
  const form = createForm(options)
  const initial = readState(form)

  // Available to useField()/useWatch()/... in this component and its children
  attachToComponent(form)

  // Reactive state
  const values = shallowRef(initial.values) as Ref<TValues>
  const errors = shallowRef(initial.errors)
  const touched = shallowRef(initial.touched)
  const dirty = shallowRef(initial.dirty)
  const isValid = shallowRef(initial.isValid)
  const isSubmitting = shallowRef(initial.isSubmitting)
  const isSubmitSuccessful = shallowRef(initial.isSubmitSuccessful)
  const submitCount = shallowRef(initial.submitCount)

  form.on('state-change', (event) => {
    const state = event.state
    values.value = state.values
    errors.value = state.errors
    touched.value = state.touched
    dirty.value = state.dirty
    isValid.value = state.isValid
    isSubmitting.value = state.isSubmitting
    isSubmitSuccessful.value = state.isSubmitSuccessful
    submitCount.value = state.submitCount
  })

  // Cleanup (destroy also removes every listener of this form)
  onDispose(() => form.destroy())

  return {
    // Form methods
    register: form.register.bind(form),
    unregister: form.unregister.bind(form),
    setValue: form.setValue.bind(form),
    setValues: form.setValues.bind(form),
    getValues: form.getValues.bind(form),
    setError: form.setError.bind(form),
    clearError: form.clearError.bind(form),
    clearErrors: form.clearErrors.bind(form),
    validate: form.validate.bind(form),
    validateField: form.validateField.bind(form),
    reset: form.reset.bind(form),
    resetField: form.resetField.bind(form),
    submit: form.submit.bind(form),
    handleSubmit: form.handleSubmit.bind(form),
    useFieldArray: form.useFieldArray.bind(form),
    watch: form.watch.bind(form),
    setFocus: form.setFocus.bind(form),

    // Reactive state
    values,
    errors,
    touched,
    dirty,
    isValid,
    isSubmitting,
    isSubmitSuccessful,
    submitCount,

    // Raw form instance
    form,
  }
}

/**
 * Provide a form to descendant components (call inside `setup()`)
 * @param form - Form instance
 */
export function provideForm<TValues extends FieldValues>(
  form: Form<TValues> | { form: Form<TValues> }
): void {
  const instance = 'form' in form && typeof (form as any).on !== 'function' ? form.form : (form as Form<TValues>)
  if (getCurrentInstance()) {
    attachToComponent(instance)
  } else {
    provide(FORM_CONTEXT_KEY, instance)
  }
}

/**
 * Inject the form provided by an ancestor (call inside `setup()`)
 * @returns Form instance
 */
export function injectForm<TValues extends FieldValues = FieldValues>(): Form<TValues> {
  const instance = getCurrentInstance()
  const form = instance
    ? (ownForms.get(instance) ?? inject(FORM_CONTEXT_KEY, null))
    : null

  if (!form) {
    throw new Error('injectForm must be used within a form provider')
  }

  return form as Form<TValues>
}

/**
 * useField composable
 * @param name - Field name
 * @param rules - Validation rules
 * @param form - Form instance (defaults to the injected form)
 * @returns Field state refs and methods
 */
export function useField(name: string, rules?: ValidationRules, form?: Form<any>) {
  const target = form ?? injectFormOrThrow('useField must be used within a form context')

  const value = shallowRef(target.getValues(name as any))
  const error = shallowRef(target.getError(name as any))
  const touched = shallowRef(target.isTouched(name as any))
  const dirty = shallowRef(target.isDirty(name as any))
  const validating = shallowRef(target.isFieldValidating(name))

  // Register field
  const registration = target.register(name, rules)

  const off = target.on('state-change', () => {
    const nextValue = target.getValues(name as any)
    if (!Object.is(nextValue, value.value)) value.value = nextValue
    error.value = target.getError(name as any)
    touched.value = target.isTouched(name as any)
    dirty.value = target.isDirty(name as any)
    validating.value = target.isFieldValidating(name)
  })

  onDispose(() => {
    off()
    if (target.getOptions().shouldUnregister) {
      target.unregister(name)
    }
  })

  return {
    register: () => registration,
    value,
    error,
    touched,
    dirty,
    validating,
    invalid: computed(() => !!error.value),
    setValue: (val: any) => target.setValue(name as any, val),
    setError: (err: string) => target.setError(name as any, err),
    clearError: () => target.clearError(name as any),
    setTouched: (val?: boolean) => target.setTouched(name as any, val),
  }
}

function injectFormOrThrow(message: string): Form<any> {
  try {
    return injectForm()
  } catch {
    throw new Error(message)
  }
}

/**
 * Watch a field value
 */
export function useWatch<TValue = any>(name: string): ComputedRef<TValue>
export function useWatch<TValue = any>(
  name: string,
  callback: WatchCallback<TValue>
): void
export function useWatch<TValue = any>(
  nameOrCallback: string | WatchCallback,
  callback?: WatchCallback<TValue>
): ComputedRef<TValue> | void {
  const form = injectForm()

  if (typeof nameOrCallback === 'string' && !callback) {
    const name = nameOrCallback
    const value = shallowRef(form.getValues(name as any))

    const off = form.on('state-change', () => {
      value.value = form.getValues(name as any)
    })
    onDispose(off)

    return computed(() => value.value)
  }

  let off: Unsubscribe | undefined
  if (typeof nameOrCallback === 'string' && callback) {
    off = form.watch(nameOrCallback as any, callback)
  } else if (typeof nameOrCallback === 'function') {
    off = form.watch(nameOrCallback as WatchCallback<any>)
  }
  if (off) onDispose(off)
}

/**
 * Subscribe to the injected form's state
 * @returns Ref holding the current form state
 */
export function useFormState<TValues extends FieldValues = FieldValues>(): Ref<FormState<TValues>> {
  const form = injectForm<TValues>()

  const state = shallowRef<FormState<TValues>>(readState(form))

  const off = form.on('state-change', (event) => {
    state.value = event.state as FormState<TValues>
  })
  onDispose(off)

  return state
}

/**
 * Vue field array: `fields` is a ref that follows every operation
 */
export interface VueFieldArrayReturn {
  fields: Ref<FieldArrayItem[]>
  append: (value: any, options?: FieldArrayOptions) => void
  prepend: (value: any, options?: FieldArrayOptions) => void
  insert: (index: number, value: any, options?: FieldArrayOptions) => void
  remove: (index?: number | number[]) => void
  swap: (indexA: number, indexB: number) => void
  move: (from: number, to: number) => void
  update: (index: number, value: any) => void
  replace: (values: any[]) => void
}

/**
 * Manage an array field of the injected form
 * @param name - Array field name
 */
export function useFieldArray(name: string): VueFieldArrayReturn {
  const form = injectForm()
  const array = form.useFieldArray(name)
  const fields = shallowRef(array.fields)

  const off = form.on('state-change', () => {
    fields.value = array.fields
  })
  onDispose(off)

  return {
    fields,
    append: array.append,
    prepend: array.prepend,
    insert: array.insert,
    remove: array.remove,
    swap: array.swap,
    move: array.move,
    update: array.update,
    replace: array.replace,
  }
}
