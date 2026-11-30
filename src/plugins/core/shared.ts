/**
 * Helpers shared by the core plugins
 * @internal
 */

import type { FieldValues, FormState } from '../../types'
import type { Kernel } from '../../kernel/kernel'

const batchDepth = new WeakMap<object, number>()
const pending = new WeakSet<object>()

/**
 * Build the current form state from the core plugins
 */
export function buildFormState<TValues extends FieldValues>(
  kernel: Kernel<TValues>
): FormState<TValues> {
  const state = kernel.getPlugin<any>('state-manager')
  const validation = kernel.getPlugin<any>('validation-engine')
  const submit = kernel.getPlugin<any>('submit-handler')

  return {
    values: state?.getValues() ?? ({} as TValues),
    errors: validation?.getErrors() ?? {},
    touched: state?.getTouched() ?? {},
    dirty: state?.getDirty() ?? {},
    isValid: validation?.isValid() ?? true,
    isSubmitting: submit?.isSubmitting() ?? false,
    isSubmitSuccessful: submit?.isSubmitSuccessful() ?? false,
    submitCount: submit?.getSubmitCount() ?? 0,
  }
}

/**
 * Emit a `state-change` event (deferred to the end of the current batch)
 */
export function notifyStateChange<TValues extends FieldValues>(
  kernel: Kernel<TValues> | null
): void {
  if (!kernel) return
  if ((batchDepth.get(kernel) ?? 0) > 0) {
    pending.add(kernel)
    return
  }
  kernel.emit({
    type: 'state-change',
    state: buildFormState(kernel),
    timestamp: Date.now(),
  })
}

/**
 * Run `fn` and emit at most one `state-change` event at the end
 */
export function batchStateChanges<TValues extends FieldValues, R>(
  kernel: Kernel<TValues> | null,
  fn: () => R
): R {
  if (!kernel) return fn()
  batchDepth.set(kernel, (batchDepth.get(kernel) ?? 0) + 1)
  try {
    return fn()
  } finally {
    const depth = (batchDepth.get(kernel) ?? 1) - 1
    batchDepth.set(kernel, depth)
    if (depth === 0 && pending.has(kernel)) {
      pending.delete(kernel)
      notifyStateChange(kernel)
    }
  }
}
