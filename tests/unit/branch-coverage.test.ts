/**
 * Behaviour at the edges of the core and optional plugins that the feature
 * tests do not reach (empty forms, boundaries, disabled options, ...)
 */
import { createForm } from '@/create-form'
import {
  createDevToolsPlugin,
  createFocusManagerPlugin,
  createPersistPlugin,
  createWizardPlugin,
  type DevToolsAPI,
  type FocusManagerAPI,
  type PersistAPI,
  type WizardAPI,
} from '@/plugins'

function focusable(): HTMLInputElement {
  const input = document.createElement('input')
  input.scrollIntoView = vi.fn()
  document.body.appendChild(input)
  return input
}

describe('focus manager edges', () => {
  afterEach(() => {
    document.body.innerHTML = ''
  })

  it('does nothing on an empty form', () => {
    const form = createForm({ initialValues: {}, onSubmit: vi.fn() })
    form.registerPlugin(createFocusManagerPlugin())
    const api = form.getPlugin<FocusManagerAPI>('focus-manager')!
    api.focusFirst()
    api.focusLast()
    api.focusNext()
    api.focusPrevious()
    expect(api.getFocusedField()).toBeNull()
  })

  it('stops at the ends of the tab order and skips refs without focus()', () => {
    const form = createForm({ initialValues: { a: '', b: '', c: '' }, onSubmit: vi.fn() })
    form.registerPlugin(createFocusManagerPlugin({ scrollBehavior: 'auto', scrollBlock: 'start' }))
    const api = form.getPlugin<FocusManagerAPI>('focus-manager')!
    const a = focusable()
    const b = focusable()
    form.register('a').ref(a)
    form.register('b').ref(b)
    form.register('c').ref({} as HTMLElement)

    // No field focused yet: previous goes to the last focusable one
    api.focusPrevious()
    expect(api.getFocusedField()).toBeNull() // `c` cannot be focused

    api.focus('b')
    expect(b.scrollIntoView).toHaveBeenCalledWith({ behavior: 'auto', block: 'start' })
    api.focusPrevious()
    expect(api.getFocusedField()).toBe('a')
    api.focusPrevious() // already first
    expect(api.getFocusedField()).toBe('a')

    api.focus('b')
    api.focusNext() // `c` cannot be focused
    expect(api.getFocusedField()).toBe('b')

    // A focused field that was unregistered is not in the order any more
    form.unregister('b')
    api.focusNext()
    api.focusPrevious()
    expect(api.getFocusedField()).toBe('b')
  })

  it('does not scroll with scrollToField: false and is inert after uninstall', () => {
    const form = createForm({ initialValues: { a: '' }, onSubmit: vi.fn() })
    form.registerPlugin(createFocusManagerPlugin({ scrollToField: false }))
    const api = form.getPlugin<FocusManagerAPI>('focus-manager')!
    const a = focusable()
    form.register('a').ref(a)
    api.focus('a')
    expect(a.scrollIntoView).not.toHaveBeenCalled()

    form.unregisterPlugin('focus-manager')
    api.focus('a')
    api.focusFirstError()
    expect(api.getTabOrder()).toEqual([])
  })

  it('focusFirstError does nothing without errors', () => {
    const form = createForm({ initialValues: { a: '' }, onSubmit: vi.fn() })
    form.registerPlugin(createFocusManagerPlugin())
    const api = form.getPlugin<FocusManagerAPI>('focus-manager')!
    form.register('a').ref(focusable())
    api.focusFirstError()
    expect(api.getFocusedField()).toBeNull()
  })
})

describe('validation edges', () => {
  it('passes values inside max / minLength and ignores non-string form-level messages', async () => {
    const form = createForm<any>({
      initialValues: { n: 5, s: 'abc', t: '' },
      onSubmit: vi.fn(),
      validate: () => ({ n: '', t: 42 as unknown as string }),
    })
    form.register('n', { max: 10 })
    form.register('s', { minLength: 2 })
    expect(await form.validate()).toBe(true)
    expect(form.getErrors()).toEqual({})
  })

  it('keeps a field error over a form-level error for the same path', async () => {
    const form = createForm<any>({
      initialValues: { a: '' },
      onSubmit: vi.fn(),
      validate: () => ({ a: 'form-level' }),
    })
    form.register('a', { required: 'field-level' })
    expect(await form.validate()).toBe(false)
    expect(form.getError('a')).toBe('field-level')
  })

  it('stops a validator chain when a newer run aborts it', async () => {
    const releases: Array<(valid: boolean) => void> = []
    const second = vi.fn(() => true)
    const form = createForm<any>({ initialValues: { a: '' }, onSubmit: vi.fn() })
    form.register('a', {
      validate: {
        slow: () => new Promise<boolean>((resolve) => releases.push(resolve)),
        second,
      },
    })
    const first = form.validateField('a')
    for (let i = 0; i < 20 && releases.length < 1; i++) await Promise.resolve()
    const newer = form.validateField('a')
    for (let i = 0; i < 20 && releases.length < 2; i++) await Promise.resolve()
    releases[0]!(true) // aborted: must not continue to `second`
    for (let i = 0; i < 20; i++) await Promise.resolve()
    expect(second).not.toHaveBeenCalled()
    releases[1]!(true)
    // the superseded run reports the newer run's result
    expect(await first).toBe(true)
    expect(await newer).toBe(true)
    expect(second).toHaveBeenCalledTimes(1)
  })
})

describe('submit and state edges', () => {
  it('setSubmitting with the current value does not notify', () => {
    const form = createForm({ initialValues: {}, onSubmit: vi.fn() })
    const listener = vi.fn()
    form.on('state-change', listener)
    form.getPlugin<{ setSubmitting(v: boolean): void }>('submit-handler')!.setSubmitting(false)
    expect(listener).not.toHaveBeenCalled()
  })

  it('focuses the first string error below empty error objects', async () => {
    const form = createForm<any>({
      initialValues: { a: {}, b: '' },
      onSubmit: vi.fn(),
      shouldFocusError: true,
    })
    form.registerPlugin({
      name: 'odd-errors',
      version: '1',
      type: 'optional',
      install() {},
      uninstall() {},
      hooks: { afterValidate: () => ({ a: {}, b: 'required' }) as any },
    })
    const b = focusable()
    form.register('b').ref(b)
    const focus = vi.spyOn(b, 'focus')
    await form.submit()
    expect(focus).toHaveBeenCalled()
  })

  it('submit without any string error does not try to focus', async () => {
    const form = createForm<any>({ initialValues: {}, onSubmit: vi.fn(), shouldFocusError: true })
    form.registerPlugin({
      name: 'object-errors',
      version: '1',
      type: 'optional',
      install() {},
      uninstall() {},
      hooks: { afterValidate: () => ({ a: { b: 1 } }) as any },
    })
    const onSubmit = form.getOptions().onSubmit
    await form.submit()
    expect(onSubmit).toHaveBeenCalled()
  })

  it('setValues ignores non-objects; reset skips undefined; resetField can keep dirty', () => {
    const form = createForm<any>({ initialValues: { a: 1, b: 2 }, onSubmit: vi.fn() })
    form.setValues(null as any)
    expect(form.getValues()).toEqual({ a: 1, b: 2 })

    form.reset({ a: 5, b: undefined })
    expect(form.getValues()).toEqual({ a: 5, b: 2 })

    form.setValue('a', 9)
    form.resetField('a', { keepDirty: true })
    expect(form.getValues().a).toBe(5)
    expect(form.isDirty('a')).toBe(true)
  })

  it('a reset of an unrelated field keeps field array ids', () => {
    const form = createForm<any>({ initialValues: { items: [1, 2], x: '' }, onSubmit: vi.fn() })
    const array = form.useFieldArray('items')
    const ids = array.fields.map((f) => f.id)
    form.resetField('x')
    expect(array.fields.map((f) => f.id)).toEqual(ids)
  })
})

describe('wizard edges', () => {
  function wizard(options: Parameters<typeof createWizardPlugin>[0]) {
    const form = createForm<any>({ initialValues: { a: '' }, onSubmit: vi.fn() })
    form.registerPlugin(createWizardPlugin(options))
    return { form, api: form.getPlugin<WizardAPI>('wizard')! }
  }

  it('blocks next() when the step validator fails and goToStep back with allowBack: false', async () => {
    const { api } = wizard({
      steps: [
        { id: 'one', title: 'One', fields: [], validate: () => false },
        { id: 'two', title: 'Two', fields: [] },
      ],
      allowBack: false,
    })
    expect(await api.next()).toBe(false)
    expect(await api.goToStep(1)).toBe(false)
    expect(api.canGoBack()).toBe(false)
  })

  it('goToStep forward validates the current step', async () => {
    const { form, api } = wizard({
      steps: [
        { id: 'one', title: 'One', fields: ['a'] },
        { id: 'two', title: 'Two', fields: [] },
      ],
      allowBack: false,
    })
    form.register('a', { required: true })
    expect(await api.goToStep(1)).toBe(false)
    form.setValue('a', 'x')
    expect(await api.goToStep(1)).toBe(true)
    expect(await api.goToStep(0)).toBe(false)
  })

  it('reports 100% progress without steps', () => {
    const { api } = wizard({ steps: [] })
    expect(api.getProgress()).toBe(100)
  })
})

describe('persist and devtools edges', () => {
  afterEach(() => {
    localStorage.clear()
  })

  it('persists only included keys and ignores non-object / undefined stored values', () => {
    const form = createForm<any>({ initialValues: { a: 1, b: 2 }, onSubmit: vi.fn() })
    form.registerPlugin(createPersistPlugin({ key: 'k', include: ['a'] }))
    const api = form.getPlugin<PersistAPI>('persist')!
    api.save()
    expect(JSON.parse(localStorage.getItem('k')!)).toEqual({ a: 1 })

    localStorage.setItem('k', '[1,2]')
    api.load()
    expect(form.getValues()).toEqual({ a: 1, b: 2 })

    const replace = createForm<any>({ initialValues: { a: 1, b: 2 }, onSubmit: vi.fn() })
    localStorage.setItem('r', '{"a":3}')
    replace.registerPlugin(
      createPersistPlugin({
        key: 'r',
        merge: 'replace',
        deserialize: () => ({ a: 3, b: undefined }),
      })
    )
    expect(replace.getValues()).toEqual({ a: 3, b: 2 })
  })

  it('devtools keeps the last 20 snapshots', () => {
    const form = createForm<any>({ initialValues: {}, onSubmit: vi.fn() })
    form.registerPlugin(createDevToolsPlugin())
    for (let i = 0; i < 25; i++) form.reset()
    expect(form.getPlugin<DevToolsAPI>('devtools')!.getSnapshots()).toHaveLength(20)
  })
})
