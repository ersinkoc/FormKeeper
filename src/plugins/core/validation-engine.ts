/**
 * Validation Engine Plugin
 * Handles sync and async validation with built-in and custom rules,
 * form-level validators and mode-based triggers.
 */

import { deepGet, setIn, unsetIn, flattenPaths, isPathRelated } from '../../utils'
import { batchStateChanges, notifyStateChange } from './shared'
import type {
  Plugin,
  FieldValues,
  ValidationRules,
  FormErrors,
  FormValidateFn,
  ValidateFn,
  ValidateResult,
  Unsubscribe,
} from '../../types'
import type { Kernel } from '../../kernel/kernel'
import type { FieldRegistryAPI } from './field-registry'
import type { StateManagerAPI } from './state-manager'

/**
 * Validation engine plugin API
 */
export interface ValidationEngineAPI<TValues extends FieldValues> {
  validate(): Promise<boolean>
  /**
   * Like `validate()`, but also returns the values that were validated (the
   * form values after the plugins' `beforeValidate` hooks). A `reset()` while
   * it runs makes it resolve `isValid: false` without publishing errors.
   */
  validateWithValues(): Promise<{ isValid: boolean; values: TValues }>
  validateField(name: string): Promise<boolean>
  getErrors(): FormErrors<TValues>
  getError(name: string): string | undefined
  setError(name: string, error: string): void
  clearError(name: string): void
  clearErrors(): void
  isValid(): boolean
  isValidating(): boolean
  isFieldValidating(name: string): boolean
  /**
   * Add a form-level validator that runs on every `validate()` (and therefore
   * on submit). Its errors block submission like field errors do.
   * @returns Function removing the validator
   */
  addFormValidator(validator: FormValidateFn<TValues>): Unsubscribe
}

function hasAnyError(obj: unknown): boolean {
  if (typeof obj === 'string') return obj.length > 0
  if (typeof obj !== 'object' || obj === null) return false
  return Object.values(obj).some(hasAnyError)
}

/**
 * Create validation engine plugin
 */
export function createValidationEnginePlugin<
  TValues extends FieldValues = FieldValues,
>(): Plugin<TValues> {
  let errors: FormErrors<TValues> = {}
  const validating = new Set<string>()
  const abortControllers = new Map<string, AbortController>()
  // Latest validation run per field: older runs never overwrite newer results
  const runTokens = new Map<string, number>()
  const latestRuns = new Map<string, Promise<boolean>>()
  let runSeq = 0
  // Bumped by a form reset: a validate() started before it publishes nothing
  let resetGeneration = 0
  // Latest validate() run: an older one publishes nothing and reports its verdict
  let validateSeq = 0
  let latestValidation: Promise<{ isValid: boolean; values: TValues }> | null = null
  const formValidators = new Set<FormValidateFn<TValues>>()
  // Paths whose error came from a form-level validator in the last validate()
  const formLevelPaths = new Set<string>()
  const subscriptions: Unsubscribe[] = []
  let kernel: Kernel<TValues> | null = null
  let fieldRegistry: FieldRegistryAPI | null = null
  let stateManager: StateManagerAPI<TValues> | null = null

  function setErrorsTree(next: FormErrors<TValues>, name: string, error: string | undefined): void {
    if (next === errors) return
    errors = next
    kernel?.callHook('onErrorChange', name, error)
    notifyStateChange(kernel)
  }

  function cancelField(name: string): void {
    abortControllers.get(name)?.abort()
    abortControllers.delete(name)
    runTokens.set(name, ++runSeq)
    latestRuns.set(name, Promise.resolve(true))
    if (validating.delete(name)) notifyStateChange(kernel)
  }

  async function computeFieldError(
    name: string,
    allValues: TValues,
    signal: AbortSignal
  ): Promise<string | undefined> {
    const rules = fieldRegistry?.getRules(name)
    const value = deepGet(allValues, name)

    // Run built-in rules
    const builtInError = await validateBuiltInRules(value, rules)
    if (builtInError) return builtInError

    // Run custom validators
    if (rules?.validate) {
      return validateCustom(value, allValues, rules.validate, signal)
    }

    return undefined
  }

  function runField(
    name: string,
    valuesOverride: TValues | undefined,
    emitEvent: boolean
  ): Promise<boolean> {
    if (!fieldRegistry || !stateManager) return Promise.resolve(true)

    // Abort previous validation for this field
    abortControllers.get(name)?.abort()
    const abortController = new AbortController()
    abortControllers.set(name, abortController)

    const token = ++runSeq
    runTokens.set(name, token)

    if (!validating.has(name)) {
      validating.add(name)
      notifyStateChange(kernel)
    }

    const allValues = valuesOverride ?? stateManager.getValues()

    const run = (async (): Promise<boolean> => {
      let error: string | undefined
      try {
        error = await computeFieldError(name, allValues, abortController.signal)
      } catch (thrown) {
        // A throwing validator must not become an unhandled rejection
        error = thrown instanceof Error && thrown.message ? thrown.message : 'Validation failed'
        kernel?.emitError(thrown, `validation:${name}`)
      }

      // A newer validation of this field started meanwhile: its result wins
      if (runTokens.get(name) !== token) {
        return latestRuns.get(name) ?? true
      }

      batchStateChanges(kernel, () => {
        abortControllers.delete(name)
        validating.delete(name)
        if (error) {
          api.setError(name, error)
        } else {
          api.clearError(name)
        }
        notifyStateChange(kernel)
      })

      if (emitEvent) {
        kernel?.emit({
          type: 'validate',
          name,
          errors,
          isValid: api.isValid(),
          timestamp: Date.now(),
        })
      }

      return !error
    })()

    latestRuns.set(name, run)
    return run
  }

  async function runFormValidators(values: TValues): Promise<Array<[string, string]>> {
    const validators: FormValidateFn<TValues>[] = []
    const optionValidator = kernel?.getOptions().validate
    if (typeof optionValidator === 'function') validators.push(optionValidator)
    validators.push(...formValidators)

    // eslint-disable-next-line @typescript-eslint/await-thenable -- validators may return a value or a Promise of one
    const results = await Promise.all(validators.map((fn) => fn(values)))
    const out: Array<[string, string]> = []
    for (const result of results) {
      if (!result || typeof result !== 'object') continue
      for (const [path, message] of flattenPaths(result)) {
        if (typeof message === 'string' && message) out.push([path, message])
      }
    }
    return out
  }

  async function runValidation(seq: number): Promise<{ isValid: boolean; values: TValues }> {
    const rawValues = stateManager?.getValues() ?? ({} as TValues)
    if (!fieldRegistry || !stateManager) return { isValid: true, values: rawValues }

    const values = kernel ? kernel.pipeHook('beforeValidate', rawValues) : rawValues
    const generation = resetGeneration

    // Errors produced by form-level validators last time are recomputed
    batchStateChanges(kernel, () => {
      formLevelPaths.forEach((path) => api.clearError(path))
      formLevelPaths.clear()
    })

    const fieldNames = fieldRegistry.getRegisteredNames()
    const results = await Promise.all(fieldNames.map((name) => runField(name, values, false)))

    if (generation !== resetGeneration) return { isValid: false, values }
    if (seq !== validateSeq && latestValidation) return latestValidation

    const formErrors = await runFormValidators(values)
    // The form was reset meanwhile: these errors are about discarded values
    if (generation !== resetGeneration) return { isValid: false, values }
    // A newer validate() started meanwhile: its errors and verdict win
    if (seq !== validateSeq && latestValidation) return latestValidation
    batchStateChanges(kernel, () => {
      for (const [path, message] of formErrors) {
        // Field-level errors take precedence
        if (!api.getError(path)) {
          api.setError(path, message)
        }
        formLevelPaths.add(path)
      }
    })

    let isValid = results.every((result) => result === true) && formErrors.length === 0

    // Let plugins post-process the errors
    if (kernel) {
      const processed = kernel.pipeHook('afterValidate', errors)
      if (processed !== errors) {
        errors = processed ?? {}
        isValid = !hasAnyError(errors)
        notifyStateChange(kernel)
      }
    }

    // Emit validate event
    kernel?.emit({
      type: 'validate',
      errors,
      isValid,
      timestamp: Date.now(),
    })

    return { isValid, values }
  }

  const api: ValidationEngineAPI<TValues> = {
    async validate(): Promise<boolean> {
      return (await api.validateWithValues()).isValid
    },

    validateWithValues(): Promise<{ isValid: boolean; values: TValues }> {
      const seq = ++validateSeq
      const run = runValidation(seq)
      latestValidation = run
      return run
    },

    validateField(name: string): Promise<boolean> {
      return runField(name, undefined, true)
    },

    getErrors(): FormErrors<TValues> {
      return errors
    },

    getError(name: string): string | undefined {
      const error = deepGet(errors, name)
      return typeof error === 'string' ? error : undefined
    },

    setError(name: string, error: string): void {
      setErrorsTree(setIn(errors, name, error, false), name, error)
    },

    clearError(name: string): void {
      setErrorsTree(unsetIn(errors, name), name, undefined)
    },

    clearErrors(): void {
      if (Object.keys(errors).length === 0) return
      errors = {}
      notifyStateChange(kernel)
    },

    isValid(): boolean {
      return !hasAnyError(errors)
    },

    isValidating(): boolean {
      return validating.size > 0
    },

    isFieldValidating(name: string): boolean {
      return validating.has(name)
    },

    addFormValidator(validator: FormValidateFn<TValues>): Unsubscribe {
      formValidators.add(validator)
      return () => {
        formValidators.delete(validator)
      }
    },
  }

  // eslint-disable-next-line @typescript-eslint/require-await -- async so callers always get a Promise (and throws as rejections)
  async function validateBuiltInRules(
    value: any,
    rules?: ValidationRules
  ): Promise<string | undefined> {
    if (!rules) return undefined

    // Required
    if (rules.required) {
      const isEmpty =
        value === undefined ||
        value === null ||
        value === '' ||
        // An unchecked checkbox: `required` means it must be checked
        value === false ||
        (typeof value === 'number' && Number.isNaN(value)) ||
        (Array.isArray(value) && value.length === 0)

      if (isEmpty) {
        return typeof rules.required === 'string' ? rules.required : 'This field is required'
      }
    }

    // Min (for numbers)
    if (rules.min !== undefined && typeof value === 'number') {
      const min = typeof rules.min === 'object' ? rules.min.value : rules.min
      if (value < min) {
        return typeof rules.min === 'object' ? rules.min.message : `Value must be at least ${min}`
      }
    }

    // Max (for numbers)
    if (rules.max !== undefined && typeof value === 'number') {
      const max = typeof rules.max === 'object' ? rules.max.value : rules.max
      if (value > max) {
        return typeof rules.max === 'object' ? rules.max.message : `Value must be at most ${max}`
      }
    }

    // MinLength (for strings/arrays)
    if (rules.minLength !== undefined) {
      const minLength =
        typeof rules.minLength === 'object' ? rules.minLength.value : rules.minLength

      const length = typeof value === 'string' || Array.isArray(value) ? value.length : 0

      if (length < minLength) {
        return typeof rules.minLength === 'object'
          ? rules.minLength.message
          : `Must be at least ${minLength} characters`
      }
    }

    // MaxLength (for strings/arrays)
    if (rules.maxLength !== undefined) {
      const maxLength =
        typeof rules.maxLength === 'object' ? rules.maxLength.value : rules.maxLength

      const length = typeof value === 'string' || Array.isArray(value) ? value.length : 0

      if (length > maxLength) {
        return typeof rules.maxLength === 'object'
          ? rules.maxLength.message
          : `Must be at most ${maxLength} characters`
      }
    }

    // Pattern (for strings)
    if (rules.pattern && typeof value === 'string') {
      const pattern = rules.pattern instanceof RegExp ? rules.pattern : rules.pattern.value

      // A global/sticky RegExp keeps `lastIndex` between calls
      pattern.lastIndex = 0
      if (!pattern.test(value)) {
        return rules.pattern instanceof RegExp ? 'Invalid format' : rules.pattern.message
      }
    }

    return undefined
  }

  async function validateCustom(
    value: any,
    formValues: TValues,
    validate: ValidateFn | Record<string, ValidateFn>,
    signal: AbortSignal
  ): Promise<string | undefined> {
    if (typeof validate === 'function') {
      const result = await validate(value, formValues, signal)
      if (signal.aborted) return undefined

      return normalizeValidateResult(result)
    }

    // Multiple validators
    for (const [, fn] of Object.entries(validate)) {
      const result = await fn(value, formValues, signal)
      if (signal.aborted) return undefined

      const error = normalizeValidateResult(result)
      if (error) return error
    }

    return undefined
  }

  function normalizeValidateResult(result: ValidateResult): string | undefined {
    if (result === true || result === undefined || result === '') return undefined
    if (result === false) return 'Validation failed'
    return result
  }

  /**
   * Validate the registered fields affected by a change/blur of `name`
   * (the field itself, its registered descendants/ancestors) plus `deps`
   */
  function trigger(name: string): void {
    if (!fieldRegistry) return
    const targets = new Set<string>()
    for (const registered of fieldRegistry.getRegisteredNames()) {
      if (isPathRelated(registered, name)) targets.add(registered)
    }
    for (const target of Array.from(targets)) {
      fieldRegistry.getRules(target)?.deps?.forEach((dep) => targets.add(dep))
    }
    targets.forEach((target) => {
      void runField(target, undefined, true)
    })
  }

  function shouldValidateOn(event: 'change' | 'blur', name: string): boolean {
    const options = kernel?.getOptions()
    if (!options) return false
    const submitCount =
      kernel?.getPlugin<{ getSubmitCount(): number }>('submit-handler')?.getSubmitCount() ?? 0
    const mode =
      submitCount > 0 && options.reValidateMode
        ? options.reValidateMode
        : (options.mode ?? 'onSubmit')

    switch (mode) {
      case 'all':
        return true
      case 'onChange':
        return event === 'change'
      case 'onBlur':
        return event === 'blur'
      case 'onTouched':
        return event === 'blur' || (stateManager?.isTouched(name) ?? false)
      default:
        return false
    }
  }

  return {
    name: 'validation-engine',
    version: '1.0.0',
    type: 'core',

    install(k: Kernel<TValues>) {
      kernel = k

      // Get references to other plugins
      fieldRegistry = kernel.getPlugin<FieldRegistryAPI>('field-registry') ?? null
      stateManager = kernel.getPlugin<StateManagerAPI<TValues>>('state-manager') ?? null

      // Mode-based validation triggers
      subscriptions.push(
        kernel.on('change', (event) => {
          // The text of an IME composition is validated once it is committed
          if (!event.shouldValidate && fieldRegistry?.isComposing(event.name)) return
          if (event.shouldValidate || shouldValidateOn('change', event.name)) {
            trigger(event.name)
          }
        }),
        kernel.on('blur', (event) => {
          if (shouldValidateOn('blur', event.name)) {
            trigger(event.name)
          }
        }),
        kernel.on('reset', (event) => {
          if (!event.name) resetGeneration++
          // In-flight validations are about the discarded values: cancel them
          // even with `keepErrors` (which only keeps the errors already set)
          const keepErrors = event.options?.keepErrors === true
          if (event.name) {
            const name = event.name
            batchStateChanges(kernel, () => {
              Array.from(runTokens.keys())
                .filter((field) => isPathRelated(field, name))
                .forEach(cancelField)
              if (!keepErrors) api.clearError(name)
            })
            return
          }
          batchStateChanges(kernel, () => {
            Array.from(runTokens.keys()).forEach(cancelField)
            if (keepErrors) return
            formLevelPaths.clear()
            api.clearErrors()
          })
        }),
        kernel.on('unregister', (event) => {
          batchStateChanges(kernel, () => {
            cancelField(event.name)
            api.clearError(event.name)
          })
        })
      )
    },

    uninstall() {
      subscriptions.splice(0).forEach((unsubscribe) => unsubscribe())
      validating.clear()
      abortControllers.forEach((controller) => controller.abort())
      abortControllers.clear()
      runTokens.clear()
      latestRuns.clear()
      formValidators.clear()
      formLevelPaths.clear()
      errors = {}
      kernel = null
      fieldRegistry = null
      stateManager = null
    },

    api: api as any,
  }
}
