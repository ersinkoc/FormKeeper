/**
 * Edge cases of the schema adapters (duck-typed schemas, so library-version
 * independent), the schema plugin lifecycle and the immutable path helpers.
 */
import { createForm } from '@/create-form'
import { createSchemaPlugin, zodAdapter, yupAdapter, joiAdapter } from '@/plugins'
import { deepSet, flattenPaths, setIn, unsetIn } from '@/utils'

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

describe('zodAdapter with minimal safeParse results', () => {
  it('issues without a path map to root; a failure without issues has no errors', () => {
    const noPath = zodAdapter({
      safeParse: () => ({ success: false, error: { issues: [{ message: 'Bad form' }] } }),
    })
    expect(noPath.validate({})).toEqual({ success: false, errors: { root: 'Bad form' } })

    const noIssues = zodAdapter({ safeParse: () => ({ success: false }) })
    expect(noIssues.validate({})).toEqual({ success: false, errors: {} })
  })

  it('validateField walks array elements, ignores unknown paths and defaults the message', () => {
    const title = {
      safeParse: (v: unknown) =>
        v ? { success: true } : { success: false, error: { issues: [] } },
    }
    const schema = { shape: { items: { element: { shape: { title } } } } }
    const adapter = zodAdapter(schema)
    expect(adapter.validateField!('items.0.title', '')).toEqual({
      success: false,
      errors: { 'items.0.title': 'Validation failed' },
    })
    expect(adapter.validateField!('items.0.title', 't')).toEqual({ success: true })
    expect(adapter.validateField!('unknown.path', 'x')).toEqual({ success: true })
  })
})

describe('yupAdapter error shapes', () => {
  const validationError = (extra: Record<string, unknown>) =>
    Object.assign(new Error('top'), { name: 'ValidationError', ...extra })

  it('maps a single error (no inner list) and path-less errors to root', async () => {
    const single = yupAdapter({
      validate: () =>
        Promise.reject(validationError({ path: 'a[0].b', message: 'Bad b', inner: [] })),
    })
    expect(await single.validate({})).toEqual({ success: false, errors: { 'a.0.b': 'Bad b' } })

    const rootOnly = yupAdapter({
      validate: () => Promise.reject(validationError({ message: 'Bad form' })),
    })
    expect(await rootOnly.validate({})).toEqual({ success: false, errors: { root: 'Bad form' } })

    const innerNoPath = yupAdapter({
      validate: () =>
        Promise.reject(validationError({ inner: [{ message: 'First' }, { message: 'Second' }] })),
    })
    expect(await innerNoPath.validate({})).toEqual({ success: false, errors: { root: 'First' } })
  })

  it('rethrows errors that are not validation errors', async () => {
    const boom = new Error('schema bug')
    const adapter = yupAdapter({
      validate: () => Promise.reject(boom),
      validateAt: () => Promise.reject(boom),
    })
    await expect(adapter.validate({})).rejects.toBe(boom)
    await expect(adapter.validateField!('a', 1)).rejects.toBe(boom)
  })
})

describe('joiAdapter error shapes', () => {
  it('an error without details still fails', () => {
    const adapter = joiAdapter({ validate: () => ({ error: { message: 'bad' } }) })
    expect(adapter.validate({})).toEqual({ success: false, errors: {} })
  })
})

describe('schema plugin lifecycle', () => {
  it('the API is inert after the plugin is removed', async () => {
    const form = createForm({
      initialValues: { a: '' },
      onSubmit: vi.fn(),
      plugins: [
        createSchemaPlugin({
          validator: { validate: () => ({ success: false, errors: { a: 'A' } }) },
        }),
      ],
    })
    const api = form.getPlugin<any>('schema')
    form.unregisterPlugin('schema')
    expect(await api.validate()).toBe(true)
    expect(await api.validateField('a')).toBe(true)
    expect(form.getErrors()).toEqual({})
  })

  it('a validation that finishes after uninstall leaves the form untouched', async () => {
    let release!: (r: { success: boolean; errors?: Record<string, string> }) => void
    const form = createForm({
      initialValues: { a: '' },
      onSubmit: vi.fn(),
      plugins: [
        createSchemaPlugin({
          validator: {
            validate: () => new Promise((resolve) => (release = resolve)),
            validateField: () => new Promise((resolve) => (release = resolve)),
          },
        }),
      ],
    })
    const api = form.getPlugin<any>('schema')

    const full = api.validate()
    form.unregisterPlugin('schema')
    release({ success: false, errors: { a: 'A' } })
    expect(await full).toBe(true)

    expect(form.getErrors()).toEqual({})
  })

  it('a field validation that finishes after uninstall reports its own result only', async () => {
    let release!: (r: { success: boolean; errors?: Record<string, string> }) => void
    const form = createForm({
      initialValues: { a: '' },
      onSubmit: vi.fn(),
      plugins: [
        createSchemaPlugin({
          validator: {
            validate: () => ({ success: true }),
            validateField: () => new Promise((resolve) => (release = resolve)),
          },
        }),
      ],
    })
    const api = form.getPlugin<any>('schema')
    const pending = api.validateField('a')
    await sleep(0)
    form.unregisterPlugin('schema')
    release({ success: false, errors: { a: 'A' } })
    expect(await pending).toBe(false)
    expect(form.getErrors()).toEqual({})
  })
})

describe('path helpers on unusual input', () => {
  it('deepSet ignores prototype paths', () => {
    const target: Record<string, unknown> = {}
    deepSet(target, '__proto__.polluted', 1)
    expect(({} as Record<string, unknown>).polluted).toBeUndefined()
    expect(target).toEqual({})
  })

  it('setIn on a non-object source starts from an empty object', () => {
    expect(setIn(null, 'a.b', 1)).toEqual({ a: { b: 1 } })
    expect(setIn(5, '0', 'x')).toEqual({ 0: 'x' })
  })

  it('unsetIn through a primitive leaves the source as is', () => {
    const source = { a: 5 }
    expect(unsetIn(source, 'a.b')).toBe(source)
  })

  it('unsetIn inside arrays copies the array and drops arrays that become empty', () => {
    expect(unsetIn([{ a: 1, b: 2 }], '0.a')).toEqual([{ b: 2 }])
    const sparse = unsetIn({ list: [1, 2] }, 'list.0')
    expect(sparse.list).toHaveLength(2)
    expect(0 in sparse.list).toBe(false)
    expect(sparse.list[1]).toBe(2)
    expect(unsetIn({ list: [1], keep: true }, 'list.0')).toEqual({ keep: true })
  })

  it('flattenPaths skips non-objects and prototype keys', () => {
    expect(flattenPaths(null)).toEqual([])
    expect(flattenPaths(JSON.parse('{"__proto__":{"x":1},"a":1}'))).toEqual([['a', 1]])
  })
})

describe('validation engine edge cases', () => {
  it('a validator throwing a non-Error reports a generic message', async () => {
    const form = createForm({ initialValues: { a: '' }, onSubmit: vi.fn() })
    form.on('error', () => {})
    form.register('a', {
      validate: () => {
        // eslint-disable-next-line @typescript-eslint/only-throw-error -- a non-Error throw on purpose
        throw 'nope'
      },
    })
    expect(await form.validate()).toBe(false)
    expect(form.getError('a')).toBe('Validation failed')
  })

  it('a form validator returning nothing adds no errors', async () => {
    const form = createForm({
      initialValues: { a: '' },
      onSubmit: vi.fn(),
      validate: () => undefined as any,
    })
    form.register('a')
    expect(await form.validate()).toBe(true)
    expect(form.getErrors()).toEqual({})
  })

  it('maxLength ignores values without a length', async () => {
    const form = createForm({ initialValues: { n: 12345 }, onSubmit: vi.fn() })
    form.register('n', { maxLength: 2 })
    expect(await form.validate()).toBe(true)
  })

  it('afterValidate may replace the errors; only non-empty messages count', async () => {
    let replacement: unknown = { a: { nested: '' }, count: 5 }
    const form = createForm({ initialValues: { a: '' }, onSubmit: vi.fn() })
    form.registerPlugin({
      name: 'rewrite-errors',
      version: '1',
      type: 'optional',
      install() {},
      uninstall() {},
      hooks: { afterValidate: () => replacement as any },
    })
    form.register('a', { required: 'A required' })
    expect(await form.validate()).toBe(true)
    replacement = null
    expect(await form.validate()).toBe(true)
    expect(form.getErrors()).toEqual({})
    replacement = { a: { nested: 'Nested error' } }
    expect(await form.validate()).toBe(false)
  })
})

describe('field arrays edge cases', () => {
  it('remove() without an index clears the array and keeps unrelated registrations', () => {
    const form = createForm({
      initialValues: { items: [{ t: 'a' }, { t: 'b' }], profile: { name: 'x' } },
      onSubmit: vi.fn(),
    })
    form.register('profile.name')
    form.register('items.1.t')
    const items = form.useFieldArray('items')
    items.remove()
    expect(form.getValues('items')).toEqual([])
    expect(items.fields).toEqual([])
    expect(form.getValues('profile.name')).toBe('x')
  })

  it('replace() with a non-array empties the array', () => {
    const form = createForm({ initialValues: { items: [1, 2] }, onSubmit: vi.fn() })
    const items = form.useFieldArray('items')
    items.replace(null as any)
    expect(form.getValues('items')).toEqual([])
    expect(items.fields).toHaveLength(0)
  })
})
