/**
 * Regression tests for bugs present in 1.0.2 (each one failed before the fix)
 */
import { createForm } from '@/create-form'
import { createAutosavePlugin, createSchemaPlugin, createWizardPlugin, zodAdapter } from '@/plugins'

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

describe('register() handlers update the form state (README vanilla example)', () => {
  it('onChange stores the value, onBlur marks touched, submit receives it', async () => {
    const onSubmit = vi.fn()
    const form = createForm({ initialValues: { email: '', password: '' }, onSubmit })
    const { onChange, onBlur } = form.register('email', { required: true })

    onChange({ target: { type: 'email', value: 'a@b.c' } })
    onBlur({})

    expect(form.getValues()).toEqual({ email: 'a@b.c', password: '' })
    expect(form.isTouched('email')).toBe(true)
    expect(form.isDirty('email')).toBe(true)

    await form.submit()
    expect(onSubmit).toHaveBeenCalledWith({ email: 'a@b.c', password: '' })
  })

  it('registration.value reads the form value', () => {
    const form = createForm({ initialValues: { a: 'x' }, onSubmit: vi.fn() })
    const registration = form.register('a')
    expect(registration.value).toBe('x')
    form.setValue('a', 'y')
    expect(registration.value).toBe('y')
  })
})

describe('prototype pollution', () => {
  afterEach(() => {
    for (const key of ['polluted', 'polluted2', 'polluted3', 'polluted4', 'isAdmin']) {
      delete (Object.prototype as any)[key]
    }
  })

  it('setValue / setError / setTouched / resetField ignore __proto__ paths', () => {
    const form = createForm({ initialValues: {} as Record<string, any>, onSubmit: vi.fn() })
    form.setValue('__proto__.polluted', 'yes')
    form.setValue('constructor.prototype.polluted2', 'yes')
    form.setError('__proto__.polluted3', 'err')
    form.setTouched('__proto__.polluted4', true)
    form.resetField('__proto__.polluted')

    expect(({} as any).polluted).toBeUndefined()
    expect(({} as any).polluted2).toBeUndefined()
    expect(({} as any).polluted3).toBeUndefined()
    expect(({} as any).polluted4).toBeUndefined()
    expect(form.getValues('constructor')).toEqual({ prototype: { polluted2: 'yes' } })
  })

  it('setValues / reset / initialValues with an own __proto__ key do not change prototypes', () => {
    const payload = JSON.parse('{"name":"x","__proto__":{"isAdmin":true}}')
    const form = createForm({ initialValues: payload, onSubmit: vi.fn() })
    form.setValues(payload)
    form.reset(payload)

    expect(({} as any).isAdmin).toBeUndefined()
    const values: Record<string, unknown> = form.getValues()
    expect(values.isAdmin).toBeUndefined()
    expect(Object.getPrototypeOf(form.getValues())).toBe(Object.prototype)
  })

  it('getValues does not expose inherited properties', () => {
    const form = createForm({ initialValues: { a: 1 }, onSubmit: vi.fn() })
    expect(form.getValues('constructor' as any)).toBeUndefined()
    expect(form.getValues('toString' as any)).toBeUndefined()
  })
})

describe('plugins passed in options', () => {
  it('are installed after the core plugins and work', async () => {
    const onSave = vi.fn()
    const form = createForm({
      initialValues: { a: '' },
      onSubmit: vi.fn(),
      plugins: [createAutosavePlugin({ onSave, debounceMs: 5 })],
    })
    form.setValue('a', 'x')
    await sleep(30)
    expect(onSave).toHaveBeenCalledWith({ a: 'x' })
  })
})

describe('async validation races', () => {
  it('a slow earlier validation never overwrites a newer result', async () => {
    const form = createForm({ initialValues: { u: '' }, onSubmit: vi.fn() })
    form.register('u', {
      validate: async (v) => {
        await sleep(v === 'slow' ? 40 : 5)
        return v === 'taken' ? 'Taken' : true
      },
    })

    form.setValue('u', 'slow')
    const first = form.validateField('u')
    form.setValue('u', 'taken')
    const second = form.validateField('u')

    expect(await second).toBe(false)
    expect(form.getError('u')).toBe('Taken')
    // the superseded run reports the latest result instead of "valid"
    expect(await first).toBe(false)
    expect(form.getError('u')).toBe('Taken')
    expect(form.isValidating()).toBe(false)
  })

  it('isValidating stays true while the newer validation runs', async () => {
    const form = createForm({ initialValues: { u: '' }, onSubmit: vi.fn() })
    form.register('u', {
      validate: async (v) => {
        await sleep(v === 'fast' ? 1 : 30)
        return true
      },
    })
    form.setValue('u', 'fast')
    const first = form.validateField('u')
    form.setValue('u', 'slow')
    const second = form.validateField('u')
    await sleep(10)
    expect(form.isFieldValidating('u')).toBe(true)
    await Promise.all([first, second])
    expect(form.isFieldValidating('u')).toBe(false)
  })

  it('submit while a change-triggered validation is pending uses the latest result', async () => {
    const onSubmit = vi.fn()
    const form = createForm({ initialValues: { u: '' }, mode: 'onChange', onSubmit })
    form.register('u', {
      validate: async (v) => {
        await sleep(20)
        return v === 'ok' || 'Bad'
      },
    })
    form.setValue('u', 'bad')
    await form.submit()
    expect(onSubmit).not.toHaveBeenCalled()
    expect(form.getError('u')).toBe('Bad')
  })

  it('a throwing validator becomes a field error and an error event, not an unhandled rejection', async () => {
    const onError = vi.fn()
    const form = createForm({ initialValues: { a: '' }, mode: 'onChange', onSubmit: vi.fn() })
    form.on('error', onError)
    form.register('a', {
      validate: () => {
        throw new Error('validator exploded')
      },
    })
    form.setValue('a', 'x')
    await sleep(5)
    expect(form.getError('a')).toBe('validator exploded')
    expect(onError).toHaveBeenCalledWith(expect.objectContaining({ context: 'validation:a' }))
  })

  it('reset discards in-flight validations', async () => {
    const form = createForm({ initialValues: { a: '' }, onSubmit: vi.fn() })
    form.register('a', {
      validate: async () => {
        await sleep(10)
        return 'Bad'
      },
    })
    const pending = form.validateField('a')
    form.reset()
    await pending
    expect(form.getErrors()).toEqual({})
  })
})

describe('error paths', () => {
  it('clearing the last nested error makes the form valid again', () => {
    const form = createForm({ initialValues: { user: { email: '' } }, onSubmit: vi.fn() })
    form.setError('user.email', 'bad')
    expect(form.isValid()).toBe(false)
    form.clearError('user.email')
    expect(form.isValid()).toBe(true)
    expect(form.getErrors()).toEqual({})
  })

  it('bracket and dot notation address the same error', async () => {
    const form = createForm({ initialValues: { items: [{ name: '' }] }, onSubmit: vi.fn() })
    form.register('items[0].name', { required: 'Req' })
    await form.validate()
    expect(form.getError('items.0.name')).toBe('Req')
    expect(form.getError('items[0].name')).toBe('Req')
    expect(form.getErrors()).toEqual({ items: { 0: { name: 'Req' } } })
  })
})

describe('setValues / reset with nested partial values', () => {
  it('setValues deep-merges plain objects', () => {
    const form = createForm({
      initialValues: { user: { name: 'a', email: 'e' }, tags: ['x'] },
      onSubmit: vi.fn(),
    })
    form.setValues({ user: { name: 'b' }, tags: ['y'] })
    expect(form.getValues()).toEqual({ user: { name: 'b', email: 'e' }, tags: ['y'] })
    expect(form.isDirty('user.name')).toBe(true)
    expect(form.isDirty('user.email')).toBe(false)
    expect(form.isDirty('user')).toBe(true)
  })

  it('reset deep-merges over the defaults', () => {
    const form = createForm({
      initialValues: { user: { name: 'a', email: 'e' } },
      onSubmit: vi.fn(),
    })
    form.reset({ user: { name: 'c' } })
    expect(form.getValues()).toEqual({ user: { name: 'c', email: 'e' } })
  })
})

describe('reset semantics', () => {
  it('clears errors and submit state unless kept', async () => {
    const form = createForm({ initialValues: { a: '' }, onSubmit: vi.fn() })
    form.register('a', { required: true })
    await form.submit()
    expect(form.getSubmitCount()).toBe(1)

    form.reset(undefined, { keepErrors: true, keepSubmitCount: true })
    expect(form.isValid()).toBe(false)
    expect(form.getSubmitCount()).toBe(1)

    form.reset()
    expect(form.getErrors()).toEqual({})
    expect(form.isValid()).toBe(true)
    expect(form.getSubmitCount()).toBe(0)
    expect(form.getTouched()).toEqual({})
  })

  it('resetField restores the value, clears its error and notifies watchers', () => {
    const form = createForm({ initialValues: { a: 'x', b: 'y' }, onSubmit: vi.fn() })
    const watcher = vi.fn()
    form.watch('a', watcher)
    form.setValue('a', 'changed')
    form.setError('a', 'bad')
    form.setError('b', 'bad')
    form.resetField('a')
    expect(form.getValues().a).toBe('x')
    expect(form.getError('a')).toBeUndefined()
    expect(form.getError('b')).toBe('bad')
    expect(form.isDirty('a')).toBe(false)
    expect(watcher).toHaveBeenLastCalledWith('x', 'changed')
  })
})

describe('documented options that were ignored', () => {
  it('setValue shouldValidate validates the field', async () => {
    const form = createForm({ initialValues: { a: '' }, onSubmit: vi.fn() })
    form.register('a', { required: 'Req' })
    form.setValue('a', '', { shouldValidate: true })
    await sleep(1)
    expect(form.getError('a')).toBe('Req')
  })

  it('setValue shouldDirty: false leaves dirty state untouched', () => {
    const form = createForm({ initialValues: { a: '' }, onSubmit: vi.fn() })
    form.setValue('a', 'x', { shouldDirty: false })
    expect(form.isDirty('a')).toBe(false)
  })

  it('form-level validate option blocks submit', async () => {
    const onSubmit = vi.fn()
    const form = createForm({
      initialValues: { password: 'a', confirm: 'b' },
      validate: (values) =>
        values.password !== values.confirm ? { confirm: 'Passwords differ' } : {},
      onSubmit,
    })
    await form.submit()
    expect(onSubmit).not.toHaveBeenCalled()
    expect(form.getError('confirm')).toBe('Passwords differ')

    form.setValue('confirm', 'a')
    await form.submit()
    expect(onSubmit).toHaveBeenCalledTimes(1)
    expect(form.getErrors()).toEqual({})
  })

  it("mode 'onTouched' validates on blur, then on change", async () => {
    const form = createForm({ initialValues: { a: '' }, mode: 'onTouched', onSubmit: vi.fn() })
    const field = form.register('a', { required: 'Req' })
    field.onChange('x')
    await sleep(1)
    expect(form.getError('a')).toBeUndefined()
    field.onChange('')
    field.onBlur(undefined)
    await sleep(1)
    expect(form.getError('a')).toBe('Req')
    field.onChange('y')
    await sleep(1)
    expect(form.getError('a')).toBeUndefined()
  })

  it('reValidateMode applies after the first submit', async () => {
    const form = createForm({
      initialValues: { a: '' },
      mode: 'onSubmit',
      reValidateMode: 'onChange',
      onSubmit: vi.fn(),
    })
    form.register('a', { required: 'Req' })
    form.setValue('a', '')
    await sleep(1)
    expect(form.getError('a')).toBeUndefined()
    await form.submit()
    expect(form.getError('a')).toBe('Req')
    form.setValue('a', 'x')
    await sleep(1)
    expect(form.getError('a')).toBeUndefined()
  })

  it('deps re-validate dependent fields', async () => {
    const form = createForm({
      initialValues: { password: 'a', confirm: 'a' },
      mode: 'onChange',
      onSubmit: vi.fn(),
    })
    form.register('confirm', {
      validate: (v, values) => v === values.password || 'Mismatch',
    })
    form.register('password', { deps: ['confirm'] })
    form.setValue('password', 'b')
    await sleep(1)
    expect(form.getError('confirm')).toBe('Mismatch')
  })
})

describe('plugin hooks', () => {
  it('hooks are removed when the plugin is unregistered', () => {
    const onValueChange = vi.fn()
    const form = createForm({ initialValues: { a: '' }, onSubmit: vi.fn() })
    form.registerPlugin({
      name: 'p',
      version: '1',
      type: 'optional',
      install() {},
      uninstall() {},
      hooks: { onValueChange },
    })
    form.unregisterPlugin('p')
    form.setValue('a', 'x')
    expect(onValueChange).not.toHaveBeenCalled()
  })

  it('beforeSubmit can transform or cancel, afterSubmit reports the outcome', async () => {
    const onSubmit = vi.fn()
    const afterSubmit = vi.fn()
    let cancel = true
    const form = createForm({ initialValues: { a: 'x' }, onSubmit })
    form.registerPlugin({
      name: 'p',
      version: '1',
      type: 'optional',
      install() {},
      uninstall() {},
      hooks: {
        beforeSubmit: (values) => (cancel ? false : { ...values, extra: true }),
        afterSubmit,
      },
    })
    await form.submit()
    expect(onSubmit).not.toHaveBeenCalled()
    cancel = false
    await form.submit()
    expect(onSubmit).toHaveBeenCalledWith({ a: 'x', extra: true })
    expect(afterSubmit).toHaveBeenLastCalledWith({ a: 'x', extra: true }, true)
    expect(form.isSubmitting()).toBe(false)
  })

  it('beforeRegister / afterRegister / beforeValidate / afterValidate / beforeReset / afterReset / onErrorChange / onStateChange run', async () => {
    const calls: string[] = []
    const form = createForm({ initialValues: { a: '' }, onSubmit: vi.fn() })
    form.registerPlugin({
      name: 'p',
      version: '1',
      type: 'optional',
      install() {},
      uninstall() {},
      hooks: {
        beforeRegister: (_name, rules) => {
          calls.push('beforeRegister')
          return { ...rules, required: 'Injected' }
        },
        afterRegister: () => {
          calls.push('afterRegister')
        },
        beforeValidate: (values) => {
          calls.push('beforeValidate')
          return values
        },
        afterValidate: (errors) => {
          calls.push('afterValidate')
          return errors
        },
        beforeReset: (values) => {
          calls.push('beforeReset')
          return values
        },
        afterReset: () => {
          calls.push('afterReset')
        },
        onErrorChange: (name, error) => {
          calls.push(`onErrorChange:${name}:${error}`)
        },
        onStateChange: () => {
          if (!calls.includes('onStateChange')) calls.push('onStateChange')
        },
      },
    })
    form.register('a')
    expect(await form.validate()).toBe(false)
    expect(form.getError('a')).toBe('Injected')
    form.reset({ a: 'z' })
    expect(calls).toEqual([
      'beforeRegister',
      'afterRegister',
      'beforeValidate',
      'onStateChange',
      'onErrorChange:a:Injected',
      'afterValidate',
      'beforeReset',
      'afterReset',
    ])
  })

  it('a failed install rolls back the registration', () => {
    const form = createForm({ initialValues: {}, onSubmit: vi.fn() })
    const bad = {
      name: 'bad',
      version: '1',
      type: 'optional' as const,
      install() {
        throw new Error('boom')
      },
      uninstall() {},
    }
    expect(() => form.registerPlugin(bad)).toThrow('boom')
    expect(() => form.registerPlugin({ ...bad, install() {} })).not.toThrow()
  })

  it('an async install rejection is reported as an error event', async () => {
    const form = createForm({ initialValues: {}, onSubmit: vi.fn() })
    const onError = vi.fn()
    form.on('error', onError)
    form.registerPlugin({
      name: 'async',
      version: '1',
      type: 'optional',
      install: async () => {
        throw new Error('async boom')
      },
      uninstall() {},
    })
    await sleep(1)
    expect(onError).toHaveBeenCalledWith(
      expect.objectContaining({ context: 'plugin:async:install' })
    )
  })
})

describe('field arrays stay aligned', () => {
  it('the handle returned by useFieldArray always shows the current fields', () => {
    const form = createForm({
      initialValues: { items: [{ n: 'a' }, { n: 'b' }] },
      onSubmit: vi.fn(),
    })
    const arr = form.useFieldArray('items')
    arr.remove(1)
    expect(arr.fields).toHaveLength(1)
    arr.replace([{ n: 'x' }, { n: 'y' }, { n: 'z' }])
    expect(arr.fields.map((f) => f.n)).toEqual(['x', 'y', 'z'])
  })

  it('registrations of removed items no longer block submit', async () => {
    const onSubmit = vi.fn()
    const form = createForm({ initialValues: { items: [{ n: 'a' }, { n: 'b' }] }, onSubmit })
    const arr = form.useFieldArray('items')
    form.register('items.0.n', { required: 'Req' })
    form.register('items.1.n', { required: 'Req' })
    arr.remove(1)
    await form.submit()
    expect(onSubmit).toHaveBeenCalledWith({ items: [{ n: 'a' }] })
  })

  it('fields follow reset and external setValue', () => {
    const form = createForm({
      initialValues: { items: [{ n: 'a' }, { n: 'b' }] },
      onSubmit: vi.fn(),
    })
    const arr = form.useFieldArray('items')
    arr.remove(0)
    form.reset()
    expect(arr.fields.map((f) => f.n)).toEqual(['a', 'b'])
    form.setValue('items', [{ n: 'q' }])
    expect(arr.fields.map((f) => f.n)).toEqual(['q'])
  })

  it('errors and touched flags move with their items', () => {
    const form = createForm({
      initialValues: { items: [{ n: '' }, { n: 'x' }, { n: 'y' }] },
      onSubmit: vi.fn(),
    })
    const arr = form.useFieldArray('items')
    form.setError('items.0.n', 'first')
    form.setError('items.2.n', 'third')
    form.setTouched('items.2.n', true)

    arr.remove(0)
    expect(form.getError('items.0.n')).toBeUndefined()
    expect(form.getError('items.1.n')).toBe('third')
    expect(form.isTouched('items.1.n')).toBe(true)

    arr.move(1, 0)
    expect(form.getError('items.0.n')).toBe('third')
    expect(form.isTouched('items.0.n')).toBe(true)

    arr.prepend({ n: 'new' })
    expect(form.getError('items.1.n')).toBe('third')

    arr.swap(0, 1)
    expect(form.getError('items.0.n')).toBe('third')

    arr.insert(0, { n: 'ins' })
    expect(form.getError('items.1.n')).toBe('third')

    arr.replace([{ n: 'r' }])
    expect(form.getErrors()).toEqual({})
  })

  it('ids stay stable and unique; primitive items keep their value', () => {
    const form = createForm({
      initialValues: { tags: ['a', 'b'], rows: [{ id: undefined, n: 1 }] },
      onSubmit: vi.fn(),
    })
    const tags = form.useFieldArray('tags')
    expect(tags.fields.map((f) => f.value)).toEqual(['a', 'b'])
    const ids = tags.fields.map((f) => f.id)
    tags.update(0, 'c')
    expect(tags.fields[0]!.id).toBe(ids[0])
    expect(form.getValues().tags).toEqual(['c', 'b'])
    const rows = form.useFieldArray('rows')
    expect(typeof rows.fields[0]!.id).toBe('string')
  })

  it('out-of-range swap/move/update are ignored instead of creating holes', () => {
    const form = createForm({ initialValues: { items: ['a', 'b'] }, onSubmit: vi.fn() })
    const arr = form.useFieldArray('items')
    arr.swap(0, 5)
    arr.move(7, 0)
    arr.update(9, 'z')
    expect(form.getValues().items).toEqual(['a', 'b'])
    arr.move(0, 99)
    expect(form.getValues().items).toEqual(['b', 'a'])
  })

  it('shouldFocus focuses the new item input', async () => {
    const form = createForm({
      initialValues: { items: [] as Array<{ n: string }> },
      onSubmit: vi.fn(),
    })
    const arr = form.useFieldArray('items')
    arr.append({ n: '' }, { shouldFocus: true })
    const input = document.createElement('input')
    document.body.appendChild(input)
    form.register('items.0.n').ref(input)
    await sleep(5)
    expect(document.activeElement).toBe(input)
    input.remove()
  })
})

describe('watch', () => {
  it('watch(name) fires for nested changes and reset; watch() passes previous values', () => {
    const form = createForm({ initialValues: { user: { name: '' } }, onSubmit: vi.fn() })
    const named = vi.fn()
    const all = vi.fn()
    form.watch('user', named)
    form.watch(all)
    form.setValue('user.name', 'x')
    expect(named).toHaveBeenCalledWith({ name: 'x' }, { name: '' })
    expect(all).toHaveBeenCalledWith({ user: { name: 'x' } }, { user: { name: '' } })
    form.reset()
    expect(named).toHaveBeenLastCalledWith({ name: '' }, { name: 'x' })
  })
})

describe('values that are not plain objects', () => {
  it('File/Blob values survive cloning and replacing one counts as dirty', () => {
    const a = new Blob(['a'])
    const b = new Blob(['bb'])
    const form = createForm({ initialValues: { file: a }, onSubmit: vi.fn() })
    expect(form.getValues().file).toBe(a)
    form.setValue('file', b)
    expect(form.isDirty('file')).toBe(true)
    form.reset()
    expect(form.getValues().file).toBe(a)
  })

  it('snapshots are immutable: getValues() before a change is not mutated', () => {
    const form = createForm({ initialValues: { user: { name: 'a' } }, onSubmit: vi.fn() })
    const before = form.getValues()
    form.setValue('user.name', 'b')
    expect(before.user.name).toBe('a')
    expect(form.getValues()).not.toBe(before)
  })

  it('setValue stores a copy of plain objects', () => {
    const form = createForm({ initialValues: { user: { name: '' } }, onSubmit: vi.fn() })
    const user = { name: 'a' }
    form.setValue('user', user)
    user.name = 'mutated'
    expect(form.getValues().user.name).toBe('a')
  })
})

describe('state-change notifications', () => {
  it('fire for errors, touched and submit status, batched per operation', async () => {
    const form = createForm({ initialValues: { a: '', b: '' }, onSubmit: vi.fn() })
    const listener = vi.fn()
    form.on('state-change', listener)
    form.setError('a', 'x')
    expect(listener).toHaveBeenCalledTimes(1)
    expect(listener.mock.calls[0]![0].state.isValid).toBe(false)
    listener.mockClear()
    form.setValues({ a: '1', b: '2' })
    expect(listener).toHaveBeenCalledTimes(1)
    listener.mockClear()
    await form.submit()
    const states = listener.mock.calls.map((c) => c[0].state.isSubmitting)
    expect(states[0]).toBe(true)
    expect(states[states.length - 1]).toBe(false)
  })
})

describe('optional plugins', () => {
  it('schema errors block submit', async () => {
    const onSubmit = vi.fn()
    const schema = {
      safeParse: (v: any) =>
        v.email.includes('@')
          ? { success: true }
          : { success: false, error: { issues: [{ path: ['email'], message: 'Invalid email' }] } },
    }
    const form = createForm({
      initialValues: { email: 'nope' },
      onSubmit,
      plugins: [createSchemaPlugin({ validator: zodAdapter(schema) })],
    })
    form.register('email')
    await form.submit()
    expect(onSubmit).not.toHaveBeenCalled()
    expect(form.getError('email')).toBe('Invalid email')

    form.setValue('email', 'a@b.c')
    await form.submit()
    expect(onSubmit).toHaveBeenCalledWith({ email: 'a@b.c' })
    expect(form.getErrors()).toEqual({})
  })

  it('autosave does not emit "error" events for successful saves and saves changes made during a save', async () => {
    const saved: string[] = []
    const form = createForm({ initialValues: { a: '' }, onSubmit: vi.fn() })
    form.registerPlugin(
      createAutosavePlugin({
        debounceMs: 1,
        onSave: async (values) => {
          await sleep(20)
          saved.push(values.a)
        },
      })
    )
    const errors = vi.fn()
    const autosave = vi.fn()
    form.on('error', errors)
    form.on('autosave', autosave)
    form.setValue('a', 'first')
    await sleep(5)
    form.setValue('a', 'second')
    await sleep(80)
    expect(errors).not.toHaveBeenCalled()
    expect(saved).toEqual(['first', 'second'])
    expect(autosave.mock.calls.map((c) => c[0].status)).toEqual([
      'start',
      'success',
      'start',
      'success',
    ])
  })

  it('wizard emits step-change (not error) and goToStep respects allowBack', async () => {
    const form = createForm({ initialValues: {}, onSubmit: vi.fn() })
    form.registerPlugin(
      createWizardPlugin({
        steps: [
          { id: 'a', title: 'A', fields: [] },
          { id: 'b', title: 'B', fields: [] },
        ],
        allowBack: false,
      })
    )
    const errors = vi.fn()
    const steps = vi.fn()
    form.on('error', errors)
    form.on('step-change', steps)
    const wizard = form.getPlugin<any>('wizard')
    expect(await wizard.next()).toBe(true)
    expect(steps).toHaveBeenCalledWith(expect.objectContaining({ from: 0, to: 1 }))
    expect(errors).not.toHaveBeenCalled()
    expect(await wizard.goToStep(0)).toBe(false)
    expect(wizard.getCurrentStep()).toBe(1)
  })
})
