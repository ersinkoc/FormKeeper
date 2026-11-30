import { createForm } from '@/create-form'
import {
  createAutosavePlugin,
  createDevToolsPlugin,
  createFocusManagerPlugin,
  createWizardPlugin,
} from '@/plugins'

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

function inputFor(form: ReturnType<typeof createForm<any>>, name: string): HTMLInputElement {
  const input = document.createElement('input')
  document.body.appendChild(input)
  form.register(name).ref(input)
  return input
}

describe('autosave plugin', () => {
  it('debounces, respects onlyWhenValid / shouldSave / disable, and reports failures', async () => {
    const onSave = vi.fn()
    const form = createForm({ initialValues: { a: '' }, onSubmit: vi.fn() })
    form.registerPlugin(
      createAutosavePlugin({
        onSave,
        debounceMs: 5,
        onlyWhenValid: true,
        shouldSave: (v) => v.a !== 'skip',
      })
    )
    const api = form.getPlugin<any>('autosave')

    form.setValue('a', '1')
    form.setValue('a', '2')
    await sleep(20)
    expect(onSave).toHaveBeenCalledTimes(1)
    expect(onSave).toHaveBeenLastCalledWith({ a: '2' })
    expect(api.getLastSaveTime()).toEqual(expect.any(Number))
    expect(api.isSaving()).toBe(false)

    form.setValue('a', 'skip')
    await sleep(20)
    expect(onSave).toHaveBeenCalledTimes(1)

    form.setError('a', 'bad')
    await api.save()
    expect(onSave).toHaveBeenCalledTimes(1)
    form.clearError('a')

    api.disable()
    expect(api.isEnabled()).toBe(false)
    form.setValue('a', '3')
    await sleep(20)
    expect(onSave).toHaveBeenCalledTimes(1)
    api.enable()
    await api.save()
    expect(onSave).toHaveBeenCalledTimes(2)

    form.unregisterPlugin('autosave')
    form.setValue('a', '4')
    await sleep(20)
    expect(onSave).toHaveBeenCalledTimes(2)
  })

  it('a failing save emits autosave:error and an error event', async () => {
    const form = createForm({ initialValues: { a: '' }, onSubmit: vi.fn() })
    form.registerPlugin(
      createAutosavePlugin({
        onSave: () => {
          throw new Error('disk full')
        },
      })
    )
    const onError = vi.fn()
    const onAutosave = vi.fn()
    form.on('error', onError)
    form.on('autosave', onAutosave)
    await form.getPlugin<any>('autosave').save()
    expect(onAutosave).toHaveBeenLastCalledWith(expect.objectContaining({ status: 'error' }))
    expect(onError).toHaveBeenCalledWith(expect.objectContaining({ context: 'autosave' }))
  })
})

describe('wizard plugin', () => {
  const steps = [
    { id: 'a', title: 'A', fields: ['name'] },
    { id: 'b', title: 'B', fields: [], validate: () => false },
    { id: 'c', title: 'C', fields: [] },
  ]

  it('validates the current step before moving forward', async () => {
    const form = createForm({ initialValues: { name: '' }, onSubmit: vi.fn() })
    form.register('name', { required: 'Req' })
    form.registerPlugin(createWizardPlugin({ steps }))
    const wizard = form.getPlugin<any>('wizard')

    expect(wizard.isFirstStep()).toBe(true)
    expect(wizard.getProgress()).toBe(33)
    expect(await wizard.next()).toBe(false)
    expect(form.getError('name')).toBe('Req')

    form.setValue('name', 'Ada')
    expect(await wizard.next()).toBe(true)
    expect(wizard.isStepCompleted(0)).toBe(true)
    expect(wizard.getCurrentStepConfig().id).toBe('b')

    // custom step validation fails
    expect(await wizard.next()).toBe(false)
    expect(await wizard.goToStep(2)).toBe(false)
    expect(await wizard.goToStep(5)).toBe(false)
    expect(await wizard.goToStep(1)).toBe(true)

    wizard.back()
    expect(wizard.getCurrentStep()).toBe(0)
    expect(wizard.canGoBack()).toBe(false)
    wizard.back()
    expect(wizard.getCurrentStep()).toBe(0)

    wizard.reset()
    expect(wizard.isStepCompleted(0)).toBe(false)
    expect(wizard.getSteps()).toHaveLength(3)
  })

  it('validateOnNext: false skips validation; last step cannot advance', async () => {
    const form = createForm({ initialValues: {}, onSubmit: vi.fn() })
    form.registerPlugin(createWizardPlugin({ steps, validateOnNext: false, initialStep: 1 }))
    const wizard = form.getPlugin<any>('wizard')
    expect(await wizard.next()).toBe(true)
    expect(wizard.isLastStep()).toBe(true)
    expect(await wizard.next()).toBe(false)
    expect(await wizard.goToStep(0)).toBe(true)
    expect(await wizard.goToStep(2)).toBe(true)
  })
})

describe('focus manager plugin', () => {
  afterEach(() => {
    document.body.innerHTML = ''
  })

  it('moves focus between registered fields and to the first error', async () => {
    const form = createForm({ initialValues: { a: '', b: '' }, onSubmit: vi.fn() })
    form.registerPlugin(createFocusManagerPlugin({ scrollToField: false }))
    const fm = form.getPlugin<any>('focus-manager')
    const a = inputFor(form, 'a')
    const b = inputFor(form, 'b')

    fm.focusNext()
    expect(document.activeElement).toBe(a)
    fm.focusNext()
    expect(document.activeElement).toBe(b)
    fm.focusPrevious()
    expect(document.activeElement).toBe(a)
    fm.focusLast()
    expect(fm.getFocusedField()).toBe('b')
    fm.focus('a')
    expect(fm.getTabOrder()).toEqual(['a', 'b'])

    b.focus()
    expect(fm.getFocusedField()).toBe('b')

    form.register('b', { required: true })
    await form.submit()
    expect(document.activeElement).toBe(b)
  })

  it('focusOnMount focuses the first field; uninstall removes the document listener', async () => {
    const add = vi.spyOn(document, 'addEventListener')
    const remove = vi.spyOn(document, 'removeEventListener')
    const form = createForm({ initialValues: { a: '' }, onSubmit: vi.fn() })
    const a = inputFor(form, 'a')
    form.registerPlugin(createFocusManagerPlugin({ focusOnMount: true }))
    await sleep(5)
    expect(document.activeElement).toBe(a)

    const listener = add.mock.calls.find((c) => c[0] === 'focusin')![1]
    form.destroy()
    expect(remove).toHaveBeenCalledWith('focusin', listener)
    add.mockRestore()
    remove.mockRestore()
  })

  it('focusPrevious without focus starts from the last field', () => {
    const form = createForm({ initialValues: { a: '', b: '' }, onSubmit: vi.fn() })
    form.registerPlugin(createFocusManagerPlugin({ focusOnError: false }))
    const fm = form.getPlugin<any>('focus-manager')
    fm.focusPrevious()
    inputFor(form, 'a')
    const b = inputFor(form, 'b')
    fm.focusPrevious()
    expect(document.activeElement).toBe(b)
  })
})

describe('devtools plugin', () => {
  it('logs events, snapshots, exports/imports and is exposed on window under its documented name', async () => {
    const logger = vi.fn()
    const form = createForm({ initialValues: { a: '' }, onSubmit: vi.fn() })
    form.registerPlugin(createDevToolsPlugin({ maxLogs: 3, logger }))
    const devtools = form.getPlugin<any>('devtools')

    expect((window as any).__FORMKEEPER_DEVTOOLS__).toBe(devtools)

    form.setValue('a', 'x')
    form.setValue('a', 'y')
    form.setValue('a', 'z')
    expect(devtools.getLogs()).toHaveLength(3)
    expect(logger).toHaveBeenCalled()

    await form.submit()
    expect(devtools.getSnapshots().length).toBeGreaterThan(0)
    expect(devtools.getSnapshot().values).toEqual({ a: 'z' })

    const exported = JSON.parse(devtools.exportJSON())
    expect(exported.values).toEqual({ a: 'z' })
    devtools.importJSON(JSON.stringify({ values: { a: 'imported' } }))
    expect(form.getValues().a).toBe('imported')
    devtools.importJSON('{bad')
    expect(devtools.getLogs().at(-1).type).toBe('import-error')

    devtools.setEnabled(false)
    expect(devtools.isEnabled()).toBe(false)
    devtools.clearLogs()
    form.setValue('a', 'q')
    expect(devtools.getLogs()).toHaveLength(0)

    form.unregisterPlugin('devtools')
    expect((window as any).__FORMKEEPER_DEVTOOLS__).toBeUndefined()
    expect(devtools.exportJSON()).toBe('{}')
    expect(devtools.getSnapshot().values).toEqual({})
  })

  it('logToConsole prints entries', () => {
    const spy = vi.spyOn(console, 'log').mockImplementation(() => {})
    const form = createForm({ initialValues: { a: '' }, onSubmit: vi.fn() })
    form.registerPlugin(createDevToolsPlugin({ logToConsole: true }))
    form.setValue('a', 'x')
    expect(spy).toHaveBeenCalledWith('[FormKeeper change]', expect.anything())
    spy.mockRestore()
    form.destroy()
  })
})
