/**
 * Schema Plugin
 * Integration with schema validation libraries (Zod, Yup, Joi, etc.)
 */

import { isPathRelated, normalizePath, parsePath, setIn } from '../../utils'
import type { Plugin, FieldValues, Unsubscribe } from '../../types'
import type { Kernel } from '../../kernel/kernel'
import type { ValidationEngineAPI } from '../core/validation-engine'
import type { StateManagerAPI } from '../core/state-manager'

/**
 * Schema validation result
 */
export interface SchemaValidationResult {
  success: boolean
  errors?: Record<string, string>
}

/**
 * Schema validator interface
 * Abstraction for different schema libraries
 */
export interface SchemaValidator<TValues extends FieldValues> {
  /** Validate the entire form values */
  validate(values: TValues): Promise<SchemaValidationResult> | SchemaValidationResult
  /**
   * Validate a single field (optional). `values` holds the whole form so that
   * nested paths and cross-field rules can be checked.
   */
  validateField?(
    name: string,
    value: any,
    values?: TValues
  ): Promise<SchemaValidationResult> | SchemaValidationResult
}

/** Join an issue path; the form-wide (empty) path maps to `root` */
function issuePath(path: ReadonlyArray<string | number> | undefined): string {
  const joined = (path ?? []).map(String).join('.')
  return joined || 'root'
}

/**
 * The message an errors object holds for `path` as an own key: a field named
 * `constructor` or `toString` must not find `Object.prototype` members.
 */
function errorAt(errors: Record<string, string> | undefined, path: string): string | undefined {
  return errors && Object.prototype.hasOwnProperty.call(errors, path) ? errors[path] : undefined
}

/** Keep the first message per path (libraries report the most relevant first) */
function addError(errors: Record<string, string>, path: string, message: string): void {
  if (!Object.prototype.hasOwnProperty.call(errors, path)) errors[path] = message
}

/** Pick the errors of one field from a full validation result */
function pickField(name: string, result: SchemaValidationResult): SchemaValidationResult {
  const key = normalizePath(name)
  const message = errorAt(result.errors, key)
  return message ? { success: false, errors: { [name]: message } } : { success: true }
}

/**
 * Zod schema adapter
 */
export function zodAdapter<TValues extends FieldValues>(schema: any): SchemaValidator<TValues> {
  const adapter: SchemaValidator<TValues> = {
    validate(values: TValues): SchemaValidationResult {
      const result = schema.safeParse(values)

      if (result.success) {
        return { success: true }
      }

      const errors: Record<string, string> = {}
      for (const issue of result.error?.issues ?? []) {
        addError(errors, issuePath(issue.path), issue.message)
      }

      return { success: false, errors }
    },

    validateField(name: string, value: any, values?: TValues): SchemaValidationResult {
      // With the whole form available, validate it and pick this field's issue
      if (values) {
        return pickField(name, adapter.validate(values) as SchemaValidationResult)
      }

      // Otherwise resolve the field schema through object shapes
      let fieldSchema: any = schema
      for (const key of parsePath(name)) {
        fieldSchema = fieldSchema?.shape?.[key] ?? fieldSchema?.element
        if (!fieldSchema) return { success: true }
      }

      const result = fieldSchema.safeParse(value)
      if (result.success) {
        return { success: true }
      }

      return {
        success: false,
        errors: { [name]: result.error.issues[0]?.message ?? 'Validation failed' },
      }
    },
  }
  return adapter
}

/**
 * Yup schema adapter
 */
export function yupAdapter<TValues extends FieldValues>(schema: any): SchemaValidator<TValues> {
  return {
    async validate(values: TValues): Promise<SchemaValidationResult> {
      try {
        await schema.validate(values, { abortEarly: false })
        return { success: true }
      } catch (error: any) {
        if (!error || error.name !== 'ValidationError') throw error
        const errors: Record<string, string> = {}

        if (error.inner && error.inner.length > 0) {
          for (const err of error.inner) {
            addError(errors, normalizePath(err.path ?? '') || 'root', err.message)
          }
        } else {
          addError(errors, normalizePath(error.path ?? '') || 'root', error.message)
        }

        return { success: false, errors }
      }
    },

    async validateField(
      name: string,
      value: any,
      values?: TValues
    ): Promise<SchemaValidationResult> {
      // validateAt needs the whole object for nested paths
      const target = values ?? setIn({}, name, value, true)
      try {
        await schema.validateAt(name, target)
        return { success: true }
      } catch (error: any) {
        if (!error || error.name !== 'ValidationError') throw error
        return {
          success: false,
          errors: { [name]: error.message },
        }
      }
    },
  }
}

/**
 * Joi schema adapter
 */
export function joiAdapter<TValues extends FieldValues>(schema: any): SchemaValidator<TValues> {
  const adapter: SchemaValidator<TValues> = {
    validate(values: TValues): SchemaValidationResult {
      const result = schema.validate(values, { abortEarly: false })

      if (!result.error) {
        return { success: true }
      }

      const errors: Record<string, string> = {}
      for (const detail of result.error.details ?? []) {
        addError(errors, issuePath(detail.path), detail.message)
      }

      return { success: false, errors }
    },

    validateField(name: string, value: any, values?: TValues): SchemaValidationResult {
      if (values) {
        return pickField(name, adapter.validate(values) as SchemaValidationResult)
      }
      try {
        const result = schema.extract(normalizePath(name)).validate(value)

        if (!result.error) {
          return { success: true }
        }

        return {
          success: false,
          errors: { [name]: result.error.message },
        }
      } catch {
        // Path not described by the schema
        return { success: true }
      }
    },
  }
  return adapter
}

/**
 * Schema plugin options
 */
export interface SchemaOptions<TValues extends FieldValues> {
  /** Schema validator */
  validator: SchemaValidator<TValues>
  /** Validate on change (default: false) */
  validateOnChange?: boolean
  /** Validate on blur (default: true) */
  validateOnBlur?: boolean
  /** Validate on submit (default: true) */
  validateOnSubmit?: boolean
}

/**
 * Schema plugin API
 */
export interface SchemaAPI {
  /** Manually trigger schema validation */
  validate(): Promise<boolean>
  /** Validate single field against schema */
  validateField(name: string): Promise<boolean>
}

/**
 * Create schema plugin
 *
 * With `validateOnSubmit` (default) the schema is registered as a form-level
 * validator of the validation engine, so its errors are part of `validate()`
 * and block `submit()`.
 * @param options - Schema options
 * @returns Schema plugin
 */
export function createSchemaPlugin<TValues extends FieldValues>(
  options: SchemaOptions<TValues>
): Plugin<TValues> {
  let kernel: Kernel<TValues> | null = null
  let validationEngine: ValidationEngineAPI<TValues> | null = null
  let stateManager: StateManagerAPI<TValues> | null = null
  const subscriptions: Unsubscribe[] = []
  // Paths that currently hold an error set by this plugin
  const schemaPaths = new Set<string>()
  const fieldRuns = new Map<string, number>()
  let runSeq = 0
  // Bumped by a form reset: a validation started before it publishes nothing
  let resetGeneration = 0

  async function runSchema(values: TValues): Promise<Record<string, string>> {
    const result = await options.validator.validate(values)
    if (result.success) return {}
    const errors = result.errors ?? {}
    return Object.keys(errors).length > 0 ? errors : { root: 'Validation failed' }
  }

  async function performValidation(): Promise<boolean> {
    if (!validationEngine || !stateManager) return true

    const generation = resetGeneration
    const errors = await runSchema(stateManager.getValues())
    const engine = validationEngine
    if (!engine) return true
    // The form was reset meanwhile: these errors are about discarded values
    if (generation !== resetGeneration) return false

    // Replace this plugin's previous errors, keep everything else
    schemaPaths.forEach((path) => {
      if (!Object.prototype.hasOwnProperty.call(errors, path)) engine.clearError(path)
    })
    schemaPaths.clear()
    for (const [field, message] of Object.entries(errors)) {
      engine.setError(field, message)
      schemaPaths.add(field)
    }

    return Object.keys(errors).length === 0
  }

  async function performFieldValidation(name: string): Promise<boolean> {
    if (!validationEngine || !stateManager) return true

    const token = ++runSeq
    fieldRuns.set(name, token)
    const generation = resetGeneration

    const values = stateManager.getValues()
    const value = stateManager.getValue(name)
    const result = options.validator.validateField
      ? await options.validator.validateField(name, value, values)
      : pickField(name, { success: false, errors: await runSchema(values) })

    // A newer validation of this field finished first, or the values it
    // validated were discarded by a reset
    if (fieldRuns.get(name) !== token || generation !== resetGeneration || !validationEngine) {
      return result.success
    }

    const message = result.success ? undefined : errorAt(result.errors, name)
    if (message) {
      validationEngine.setError(name, message)
      schemaPaths.add(normalizePath(name))
      return false
    }

    validationEngine.clearError(name)
    schemaPaths.delete(normalizePath(name))
    return true
  }

  function report(promise: Promise<unknown>): void {
    promise.catch((error) => kernel?.emitError(error, 'schema'))
  }

  const api: SchemaAPI = {
    async validate(): Promise<boolean> {
      return performValidation()
    },

    async validateField(name: string): Promise<boolean> {
      return performFieldValidation(name)
    },
  }

  return {
    name: 'schema',
    version: '1.0.0',
    type: 'optional',

    install(k: Kernel<TValues>) {
      kernel = k
      validationEngine = kernel.getPlugin<ValidationEngineAPI<TValues>>('validation-engine') ?? null
      stateManager = kernel.getPlugin<StateManagerAPI<TValues>>('state-manager') ?? null

      // Validate on change
      if (options.validateOnChange) {
        subscriptions.push(
          kernel.on('change', (event) => {
            report(performFieldValidation(event.name))
          })
        )
      }

      // Validate on blur
      if (options.validateOnBlur !== false) {
        subscriptions.push(
          kernel.on('blur', (event) => {
            report(performFieldValidation(event.name))
          })
        )
      }

      // A reset discards the values that running validations are about
      subscriptions.push(
        kernel.on('reset', (event) => {
          if (!event.name) {
            resetGeneration++
            return
          }
          const name = event.name
          Array.from(fieldRuns.keys())
            .filter((field) => isPathRelated(field, name))
            .forEach((field) => fieldRuns.set(field, ++runSeq))
        })
      )

      // Validate on submit: part of validate(), so errors block submission
      if (options.validateOnSubmit !== false && validationEngine) {
        subscriptions.push(validationEngine.addFormValidator((values) => runSchema(values)))
      }
    },

    uninstall() {
      subscriptions.splice(0).forEach((unsubscribe) => unsubscribe())
      schemaPaths.clear()
      fieldRuns.clear()
      kernel = null
      validationEngine = null
      stateManager = null
    },

    api: api as any,
  }
}
