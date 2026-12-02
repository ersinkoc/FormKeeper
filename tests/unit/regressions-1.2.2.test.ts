/**
 * Regression tests for bugs present in 1.2.1 (each one failed before the fix)
 */
import { createForm, type Form } from '@/create-form'

function deferred<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((r) => (resolve = r))
  return { promise, resolve }
}

/** Flush microtasks until `cond` holds (no timers involved) */
async function until(cond: () => boolean): Promise<void> {
  for (let i = 0; i < 200 && !cond(); i++) await Promise.resolve()
  expect(cond()).toBe(true)
}

/** A form whose first `name` validation waits for the test; later ones pass */
function gatedForm(validate?: () => Record<string, string>) {
  const gates: Array<ReturnType<typeof deferred<string | true>>> = []
  const onSubmit = vi.fn()
  const onError = vi.fn()
  const form = createForm<{ name: string; other: string }>({
    initialValues: { name: '', other: 'o' },
    onSubmit,
    onError,
    validate,
  })
  form.register('name', {
    validate: () => {
      if (gates.length >= 1) return true
      const d = deferred<string | true>()
      gates.push(d)
      return d.promise
    },
  })
  return { form, gates, onSubmit, onError }
}

describe('1.2.2 regressions', () => {
  describe('reset() during submit', () => {
    it('cancels a submit that is still validating', async () => {
      const { form, gates, onSubmit, onError } = gatedForm()
      const events: string[] = []
      form.on('submit-success', () => events.push('success'))
      form.on('submit-error', () => events.push('error'))
      form.setValue('name', 'typed')

      const submitting = form.submit()
      await until(() => gates.length === 1)
      form.reset()
      gates[0]!.resolve(true)
      await submitting

      // 1.2.1 validated the reset values again and submitted { name: '' }
      expect(onSubmit).not.toHaveBeenCalled()
      expect(onError).not.toHaveBeenCalled()
      expect(events).toEqual([])
      expect(form.isSubmitting()).toBe(false)

      // The next submit works
      form.setValue('name', 'again')
      await form.submit()
      expect(onSubmit).toHaveBeenCalledWith({ name: 'again', other: 'o' })
    })

    it('resetField() does not cancel, reset() inside onSubmit completes the submit', async () => {
      const { form, gates, onSubmit } = gatedForm()
      const submitting = form.submit()
      await until(() => gates.length === 1)
      form.resetField('other')
      gates[0]!.resolve(true)
      await submitting
      expect(onSubmit).toHaveBeenCalledTimes(1)

      const resetting: Form<{ a: string }> = createForm({
        initialValues: { a: '1' },
        onSubmit: (): void => resetting.reset(),
      })
      resetting.setValue('a', '2')
      await resetting.submit()
      expect(resetting.isSubmitSuccessful()).toBe(true)
      expect(resetting.getValues()).toEqual({ a: '1' })
    })
  })

  it('reset() during validate() does not publish errors for the discarded values', async () => {
    const { form, gates } = gatedForm(() => ({ name: 'form-level' }))
    const validating = form.validate()
    await until(() => gates.length === 1)
    form.reset()
    gates[0]!.resolve('field error')

    expect(await validating).toBe(false)
    // 1.2.1 published { name: 'form-level' } after the reset
    expect(form.getErrors()).toEqual({})
  })

  it('reset({ keepErrors: true }) drops in-flight validations of the discarded values', async () => {
    const { form, gates } = gatedForm()
    form.setError('other', 'kept')
    const validating = form.validateField('name')
    await until(() => gates.length === 1)
    form.reset(undefined, { keepErrors: true })
    expect(form.isValidating()).toBe(false)
    gates[0]!.resolve('stale error')
    await validating

    // 1.2.1 published { name: 'stale error' } after the reset
    expect(form.getErrors()).toEqual({ other: 'kept' })
  })

  it('submits the values validation saw (after beforeValidate hooks)', async () => {
    const onSubmit = vi.fn()
    const beforeSubmit = vi.fn((values: { name: string }) => values)
    const form = createForm({ initialValues: { name: '  bob  ' }, onSubmit })
    form.register('name', { pattern: { value: /^\S+$/, message: 'no spaces' } })
    form.registerPlugin({
      name: 'trim',
      version: '1',
      type: 'optional',
      install() {},
      uninstall() {},
      hooks: {
        beforeValidate: (values) => ({ ...values, name: values.name.trim() }),
        beforeSubmit,
      },
    })

    await form.submit()

    // 1.2.1 submitted '  bob  ', which was never validated
    expect(beforeSubmit).toHaveBeenCalledWith({ name: 'bob' })
    expect(onSubmit).toHaveBeenCalledWith({ name: 'bob' })
    expect(form.getValues()).toEqual({ name: '  bob  ' })
  })
})
