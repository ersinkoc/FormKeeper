/**
 * Submit Handler Plugin
 * Handles form submission, validation, and error focusing
 */

import type { Plugin, FieldValues } from '../../types'
import type { Kernel } from '../../kernel/kernel'
import type { ValidationEngineAPI } from './validation-engine'
import type { StateManagerAPI } from './state-manager'
import type { FieldRegistryAPI } from './field-registry'
import { firstInDocument, notifyStateChange } from './shared'
import { deepEqual } from '../../utils'

/** Validation passes per submit while values keep changing under it */
const MAX_VALIDATION_ROUNDS = 5

/**
 * Anything with an optional `preventDefault()`: a DOM `Event`, React's
 * `FormEvent`, Vue/Svelte submit events, or nothing at all.
 */
export interface SubmitEventLike {
  preventDefault?(): void
  stopPropagation?(): void
}

/**
 * Submit handler plugin API
 */
export interface SubmitHandlerAPI<_TValues extends FieldValues = FieldValues> {
  submit(): Promise<void>
  handleSubmit(e?: SubmitEventLike): Promise<void>
  isSubmitting(): boolean
  isSubmitSuccessful(): boolean
  getSubmitCount(): number
  setSubmitting(submitting: boolean): void
}

/**
 * Create submit handler plugin
 */
export function createSubmitHandlerPlugin<
  TValues extends FieldValues = FieldValues,
>(): Plugin<TValues> {
  let _isSubmitting = false
  let _isSubmitSuccessful = false
  let _submitCount = 0
  let kernel: Kernel<TValues> | null = null
  let validationEngine: ValidationEngineAPI<TValues> | null = null
  let stateManager: StateManagerAPI<TValues> | null = null
  let fieldRegistry: FieldRegistryAPI | null = null
  let unsubscribeReset: (() => void) | null = null
  // Bumped by a form reset: a submit still validating is cancelled
  let resetGeneration = 0

  const api: SubmitHandlerAPI<TValues> = {
    async handleSubmit(e?: SubmitEventLike): Promise<void> {
      e?.preventDefault?.()
      e?.stopPropagation?.()

      await api.submit()
    },

    async submit(): Promise<void> {
      if (_isSubmitting || !kernel) return

      // Keep a reference: destroy() during an async submit nulls `kernel`
      const k = kernel
      let values = stateManager?.getValues() ?? ({} as TValues)
      const generation = resetGeneration

      try {
        _isSubmitting = true
        _submitCount++
        _isSubmitSuccessful = false
        notifyStateChange(k)

        // Emit submit event
        k.emit({
          type: 'submit',
          values,
          timestamp: Date.now(),
        })

        // Validate all fields. Values edited while an async validator was
        // pending get validated again: the superseded runs report the newer
        // runs' verdicts, which must not vouch for the older snapshot.
        let isValid = true
        if (validationEngine) {
          for (let round = 1; ; round++) {
            const raw = stateManager?.getValues() ?? values
            // Submit exactly what was validated (after `beforeValidate` hooks)
            const result = await validationEngine.validateWithValues()
            // reset() or destroy() while validating cancels the submit (the
            // `finally` below clears the submitting state)
            if (generation !== resetGeneration || kernel !== k) return
            isValid = result.isValid
            values = result.values
            const current = stateManager?.getValues() ?? raw
            if (current === raw || deepEqual(current, raw)) break
            if (round >= MAX_VALIDATION_ROUNDS) {
              // Values keep changing under validation: never submit them unvalidated
              isValid = false
              break
            }
          }
        }

        if (!isValid) {
          const errors = validationEngine?.getErrors() ?? {}

          // Mark all registered fields as touched so errors are displayed
          if (fieldRegistry) {
            stateManager?.setTouchedMany(fieldRegistry.getRegisteredNames(), true)
          }

          // Focus first error if enabled
          const options = k.getOptions()
          if (options.shouldFocusError) {
            focusFirstError(errors)
          }

          // Call error handler
          if (options.onError) {
            const result: unknown = options.onError(errors)
            // An async onError's rejection is reported like a sync throw
            if (result && typeof (result as Promise<unknown>).then === 'function') {
              ;(result as Promise<unknown>).then(undefined, (error: unknown) =>
                k.emitError(error, 'submit')
              )
            }
          }

          // Reset submitting state BEFORE emitting event so React gets the correct state
          _isSubmitting = false

          notifyStateChange(k)

          // Emit submit-error event
          k.emit({
            type: 'submit-error',
            errors,
            timestamp: Date.now(),
          })

          k.callHook('afterSubmit', values, false)
          return
        }

        // Let plugins transform the values or cancel the submit
        const transformed = k.pipeHook<TValues | false>('beforeSubmit', values)
        if (transformed === false) {
          return
        }
        values = transformed

        // Call submit handler
        const options = k.getOptions()
        await options.onSubmit(values)

        _isSubmitSuccessful = true
        _isSubmitting = false
        notifyStateChange(k)

        // Emit submit-success event
        k.emit({
          type: 'submit-success',
          values,
          timestamp: Date.now(),
        })

        k.callHook('afterSubmit', values, true)
      } catch (error) {
        k.emitError(error, 'submit')
        k.callHook('afterSubmit', values, false)
      } finally {
        if (_isSubmitting) {
          _isSubmitting = false
          notifyStateChange(k)
        }
      }
    },

    isSubmitting(): boolean {
      return _isSubmitting
    },

    isSubmitSuccessful(): boolean {
      return _isSubmitSuccessful
    },

    getSubmitCount(): number {
      return _submitCount
    },

    setSubmitting(submitting: boolean): void {
      if (_isSubmitting === submitting) return
      _isSubmitting = submitting
      notifyStateChange(kernel)
    },
  }

  /** Focus (and scroll to) the invalid field that comes first on the page */
  function focusFirstError(errors: any): void {
    if (!fieldRegistry) return
    const elements: HTMLElement[] = []
    for (const path of errorPaths(errors)) {
      const element = fieldRegistry.getRef(path)
      if (element && typeof element.focus === 'function') elements.push(element)
    }
    const element = firstInDocument(elements)
    if (!element) return
    element.focus()

    // Scroll into view if needed
    if (typeof element.scrollIntoView === 'function') {
      element.scrollIntoView({ behavior: 'smooth', block: 'center' })
    }
  }

  /** Paths of every error message in `errors`, in object order */
  function errorPaths(errors: any, prefix = '', out: string[] = []): string[] {
    for (const [key, value] of Object.entries(errors)) {
      const path = prefix ? `${prefix}.${key}` : key

      if (typeof value === 'string') {
        if (value) out.push(path)
      } else if (typeof value === 'object' && value !== null) {
        errorPaths(value, path, out)
      }
    }

    return out
  }

  return {
    name: 'submit-handler',
    version: '1.0.0',
    type: 'core',

    install(k: Kernel<TValues>) {
      kernel = k
      validationEngine = kernel.getPlugin<ValidationEngineAPI<TValues>>('validation-engine') ?? null
      stateManager = kernel.getPlugin<StateManagerAPI<TValues>>('state-manager') ?? null
      fieldRegistry = kernel.getPlugin<FieldRegistryAPI>('field-registry') ?? null

      // reset() clears the submit state unless `keepSubmitCount` is set
      unsubscribeReset = kernel.on('reset', (event) => {
        if (event.name) return
        resetGeneration++
        if (event.options?.keepSubmitCount) return
        _submitCount = 0
        _isSubmitSuccessful = false
      })
    },

    uninstall() {
      unsubscribeReset?.()
      unsubscribeReset = null
      _isSubmitting = false
      _isSubmitSuccessful = false
      _submitCount = 0
      kernel = null
      validationEngine = null
      stateManager = null
      fieldRegistry = null
    },

    api: api as any,
  }
}
