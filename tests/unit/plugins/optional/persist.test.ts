import { createForm } from '@/create-form'
import { createPersistPlugin } from '@/plugins'

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

describe('persist plugin', () => {
  beforeEach(() => {
    localStorage.clear()
    sessionStorage.clear()
  })

  afterEach(() => {
    delete (Object.prototype as any).isAdmin
  })

  it('loads persisted values on install and saves changes (debounced)', async () => {
    localStorage.setItem('k', JSON.stringify({ name: 'saved' }))
    const form = createForm({
      initialValues: { name: '', other: 'x' },
      onSubmit: vi.fn(),
      plugins: [createPersistPlugin({ key: 'k', debounceMs: 5 })],
    })
    expect(form.getValues()).toEqual({ name: 'saved', other: 'x' })

    form.setValue('name', 'new')
    await sleep(20)
    expect(JSON.parse(localStorage.getItem('k')!)).toEqual({ name: 'new', other: 'x' })
  })

  it('include / exclude / sessionStorage / custom serializers', () => {
    const form = createForm({
      initialValues: { a: 1, b: 2, c: 3 },
      onSubmit: vi.fn(),
      plugins: [createPersistPlugin({ key: 's', storage: 'session', exclude: ['b'] })],
    })
    const api = form.getPlugin<any>('persist')
    api.save()
    expect(JSON.parse(sessionStorage.getItem('s')!)).toEqual({ a: 1, c: 3 })
    expect(api.hasPersistedData()).toBe(true)
    expect(api.getPersistedData()).toBe('{"a":1,"c":3}')
    api.clear()
    expect(api.hasPersistedData()).toBe(false)

    const form2 = createForm({
      initialValues: { a: 1, b: 2 },
      onSubmit: vi.fn(),
      plugins: [
        createPersistPlugin({
          key: 'i',
          include: ['a'],
          serialize: (v) => `custom:${v.a}`,
          deserialize: (d) => ({ a: Number(d.split(':')[1]) * 10 }),
        }),
      ],
    })
    const api2 = form2.getPlugin<any>('persist')
    api2.save()
    expect(localStorage.getItem('i')).toBe('custom:1')
    api2.load()
    expect(form2.getValues().a).toBe(10)
  })

  it('merge deep-merges, replace swaps top-level values', () => {
    localStorage.setItem('m', JSON.stringify({ user: { name: 'p' } }))
    const merged = createForm({
      initialValues: { user: { name: '', email: 'e' } },
      onSubmit: vi.fn(),
      plugins: [createPersistPlugin({ key: 'm' })],
    })
    expect(merged.getValues()).toEqual({ user: { name: 'p', email: 'e' } })

    const replaced = createForm({
      initialValues: { user: { name: '', email: 'e' } },
      onSubmit: vi.fn(),
      plugins: [createPersistPlugin({ key: 'm', merge: 'replace' })],
    })
    expect(replaced.getValues()).toEqual({ user: { name: 'p' } })
  })

  it('persisted __proto__ payloads cannot pollute or change prototypes', () => {
    localStorage.setItem('p', '{"__proto__":{"isAdmin":true},"name":"x"}')
    for (const merge of ['merge', 'replace'] as const) {
      const form = createForm({
        initialValues: { name: '' },
        onSubmit: vi.fn(),
        plugins: [createPersistPlugin({ key: 'p', merge })],
      })
      expect(form.getValues().name).toBe('x')
      expect((form.getValues() as any).isAdmin).toBeUndefined()
      expect(({} as any).isAdmin).toBeUndefined()
    }
  })

  it('invalid JSON is ignored', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {})
    localStorage.setItem('bad', '{oops')
    const form = createForm({
      initialValues: { a: 1 },
      onSubmit: vi.fn(),
      plugins: [createPersistPlugin({ key: 'bad' })],
    })
    expect(form.getValues()).toEqual({ a: 1 })
    spy.mockRestore()
  })

  it('removes its listeners on uninstall', async () => {
    const remove = vi.spyOn(window, 'removeEventListener')
    const form = createForm({
      initialValues: { a: 1 },
      onSubmit: vi.fn(),
      plugins: [createPersistPlugin({ key: 'u', debounceMs: 1 })],
    })
    form.setValue('a', 2)
    form.unregisterPlugin('persist')
    form.setValue('a', 3)
    await sleep(10)
    expect(localStorage.getItem('u')).toBeNull()
    expect(remove).toHaveBeenCalledWith('beforeunload', expect.any(Function))
    remove.mockRestore()
  })

  it('is a silent no-op when storage is unavailable', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const original = Object.getOwnPropertyDescriptor(window, 'localStorage')!
    Object.defineProperty(window, 'localStorage', {
      configurable: true,
      get() {
        throw new Error('SecurityError')
      },
    })
    try {
      const form = createForm({
        initialValues: { a: 1 },
        onSubmit: vi.fn(),
        plugins: [createPersistPlugin({ key: 'x', debounceMs: 1 })],
      })
      const api = form.getPlugin<any>('persist')
      form.setValue('a', 2)
      api.save()
      api.clear()
      expect(api.hasPersistedData()).toBe(false)
      expect(api.getPersistedData()).toBeNull()
      await sleep(5)
      expect(spy).not.toHaveBeenCalled()
    } finally {
      Object.defineProperty(window, 'localStorage', original)
      spy.mockRestore()
    }
  })
})
