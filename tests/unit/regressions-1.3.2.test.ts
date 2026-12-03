/**
 * Regression tests for async races present in 1.3.1 (each one failed before the fix)
 */
import { createForm } from '@/create-form'
import { createSchemaPlugin, createWizardPlugin, type WizardAPI } from '@/plugins'

function deferred<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((r) => (resolve = r))
  return { promise, resolve }
}

/** Let pending microtasks run (no timers involved) */
async function flush(): Promise<void> {
  for (let i = 0; i < 20; i++) await Promise.resolve()
}

describe('submit() and destroy()', () => {
  it('does not call onSubmit when the form is destroyed while validating', async () => {
    const onSubmit = vi.fn()
    const onError = vi.fn()
    const gate = deferred<string | true>()
    const form = createForm({ initialValues: { name: 'taken' }, onSubmit, onError })
    form.register('name', { validate: () => gate.promise })

    const submitting = form.submit()
    await flush()
    form.destroy()
    gate.resolve('Name is taken')
    await submitting

    expect(onSubmit).not.toHaveBeenCalled()
    expect(onError).not.toHaveBeenCalled()
  })
})

describe('validate() called again while running', () => {
  it('keeps the form-level errors of the newer run', async () => {
    const gates: Array<ReturnType<typeof deferred<Record<string, string>>>> = []
    const form = createForm({
      initialValues: { password: 'a', confirm: 'b' },
      onSubmit: () => {},
      validate: () => {
        const gate = deferred<Record<string, string>>()
        gates.push(gate)
        return gate.promise
      },
    })
    form.register('password')
    form.register('confirm')

    const first = form.validate()
    await flush()
    form.setValue('confirm', 'a')
    const second = form.validate()
    await flush()
    expect(gates).toHaveLength(2)

    gates[1]!.resolve({})
    expect(await second).toBe(true)
    gates[0]!.resolve({ confirm: 'Passwords must match' })

    // The older run reports the newer run's verdict and publishes nothing
    expect(await first).toBe(true)
    expect(form.getError('confirm')).toBeUndefined()
  })
})

describe('wizard navigation while a step validates', () => {
  const steps = [
    { id: 'a', title: 'A', fields: ['a'] },
    { id: 'b', title: 'B', fields: ['b'] },
    { id: 'c', title: 'C', fields: [] },
  ]

  function wizardForm() {
    const gate = deferred<true>()
    const form = createForm({
      initialValues: { a: 'x', b: '' },
      onSubmit: () => {},
      plugins: [createWizardPlugin({ steps })],
    })
    form.register('a', { validate: () => gate.promise })
    form.register('b', { required: true })
    return { gate, wizard: form.getPlugin<WizardAPI>('wizard')! }
  }

  it('a double next() moves one step, not past an unvalidated one', async () => {
    const { gate, wizard } = wizardForm()
    const first = wizard.next()
    const second = wizard.next()
    gate.resolve(true)

    // Exactly one of them moves the wizard
    expect((await Promise.all([first, second])).filter(Boolean)).toHaveLength(1)
    expect(wizard.getCurrentStep()).toBe(1)
    expect(wizard.isStepCompleted(1)).toBe(false)
  })

  it('next() finishing after reset() does not move the wizard', async () => {
    const { gate, wizard } = wizardForm()
    const next = wizard.next()
    await flush()
    wizard.reset()
    gate.resolve(true)

    expect(await next).toBe(false)
    expect(wizard.getCurrentStep()).toBe(0)
    expect(wizard.isStepCompleted(0)).toBe(false)
  })

  it('goToStep() finishing after back() does not move the wizard', async () => {
    const gate = deferred<true>()
    const form = createForm({
      initialValues: { a: 'x', b: 'y' },
      onSubmit: () => {},
      plugins: [createWizardPlugin({ steps })],
    })
    form.register('a')
    form.register('b', { validate: () => gate.promise })
    const w = form.getPlugin<WizardAPI>('wizard')!
    expect(await w.next()).toBe(true)

    const jump = w.goToStep(2)
    await flush()
    w.back()
    gate.resolve(true)

    expect(await jump).toBe(false)
    expect(w.getCurrentStep()).toBe(0)
  })
})

describe('schema plugin and reset()', () => {
  it('does not publish a field error for values discarded by reset()', async () => {
    const gate = deferred<{ success: boolean; errors?: Record<string, string> }>()
    const form = createForm({
      initialValues: { email: '' },
      onSubmit: () => {},
      plugins: [
        createSchemaPlugin({
          validator: { validate: () => ({ success: true }), validateField: () => gate.promise },
        }),
      ],
    })
    form.register('email')
    form.setValue('email', 'not-an-email')
    void form
      .getPlugin<{ validateField(name: string): Promise<boolean> }>('schema')!
      .validateField('email')
    await flush()
    form.reset()
    gate.resolve({ success: false, errors: { email: 'Invalid email' } })
    await flush()

    expect(form.getError('email')).toBeUndefined()
  })

  it('does not publish schema errors for values discarded by reset()', async () => {
    const gate = deferred<{ success: boolean; errors?: Record<string, string> }>()
    const form = createForm({
      initialValues: { email: '' },
      onSubmit: () => {},
      plugins: [createSchemaPlugin({ validator: { validate: () => gate.promise } })],
    })
    form.register('email')
    const validating = form.getPlugin<{ validate(): Promise<boolean> }>('schema')!.validate()
    await flush()
    form.reset()
    gate.resolve({ success: false, errors: { email: 'Invalid email' } })

    expect(await validating).toBe(false)
    expect(form.getError('email')).toBeUndefined()
  })

  it('still publishes the error when the form was not reset', async () => {
    const gate = deferred<{ success: boolean; errors?: Record<string, string> }>()
    const form = createForm({
      initialValues: { email: '' },
      onSubmit: () => {},
      plugins: [
        createSchemaPlugin({
          validator: { validate: () => ({ success: true }), validateField: () => gate.promise },
        }),
      ],
    })
    form.register('email')
    const validating = form
      .getPlugin<{ validateField(name: string): Promise<boolean> }>('schema')!
      .validateField('email')
    gate.resolve({ success: false, errors: { email: 'Invalid email' } })

    expect(await validating).toBe(false)
    expect(form.getError('email')).toBe('Invalid email')
  })
})
