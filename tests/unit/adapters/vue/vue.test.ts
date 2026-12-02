import { createApp, defineComponent, effectScope, h, nextTick } from 'vue'
import {
  useForm,
  useField,
  provideForm,
  injectForm,
  useWatch,
  useFormState,
  useFieldArray,
} from '@/adapters/vue'
import { createForm } from '@/create-form'

function mount(setup: () => () => any) {
  const el = document.createElement('div')
  const app = createApp(defineComponent({ setup }))
  app.mount(el)
  return { el, app }
}

describe('Vue adapter', () => {
  it('useForm refs follow value, error, touched and submit changes', async () => {
    const scope = effectScope()
    const form = scope.run(() => useForm({ initialValues: { email: '' }, onSubmit: vi.fn() }))!
    form.register('email', { required: 'Req' })

    form.setValue('email', 'a')
    expect(form.values.value.email).toBe('a')
    expect(form.dirty.value).toEqual({ email: true })

    form.setValue('email', '')
    await form.submit()
    expect(form.errors.value).toEqual({ email: 'Req' })
    expect(form.isValid.value).toBe(false)
    expect(form.touched.value).toEqual({ email: true })
    expect(form.submitCount.value).toBe(1)
    expect(form.isSubmitting.value).toBe(false)

    form.reset()
    expect(form.errors.value).toEqual({})
    expect(form.values.value).toEqual({ email: '' })

    scope.stop()
    expect(form.form.listPlugins()).toEqual([])
  })

  it('provide/inject: useField renders updates and cleans up on unmount', async () => {
    const form = createForm({ initialValues: { name: '' }, mode: 'onChange', onSubmit: vi.fn() })
    const Child = defineComponent({
      setup() {
        const field = useField('name', { required: 'Req' })
        return () => h('span', `${field.value.value}|${field.error.value ?? ''}`)
      },
    })
    const { el, app } = mount(() => {
      provideForm(form)
      return () => h(Child)
    })

    form.setValue('name', 'Ada')
    await nextTick()
    expect(el.textContent).toBe('Ada|')

    form.setValue('name', '')
    await new Promise((r) => setTimeout(r, 1))
    await nextTick()
    expect(el.textContent).toBe('|Req')

    app.unmount()
    // the component's subscription is gone (see the useWatch test for the
    // callback count); changes after unmount are harmless
    expect(() => form.setValue('name', 'x')).not.toThrow()
    expect(el.textContent).toBe('')
  })

  it('two forms provided in different subtrees do not clobber each other', () => {
    const a = createForm({ initialValues: { v: 'a' }, onSubmit: vi.fn() })
    const b = createForm({ initialValues: { v: 'b' }, onSubmit: vi.fn() })
    const seen: string[] = []
    const Reader = defineComponent({
      setup() {
        seen.push(injectForm().getValues().v)
        return () => null
      },
    })
    mount(() => {
      provideForm(a)
      return () => h(Reader)
    })
    mount(() => {
      provideForm(b)
      return () => h(Reader)
    })
    expect(seen).toEqual(['a', 'b'])
  })

  it('injectForm outside a provider throws', () => {
    expect(() => injectForm()).toThrow('injectForm must be used within a form provider')
    expect(() => useField('x')).toThrow('useField must be used within a form context')
  })

  it('useWatch, useFormState and useFieldArray are reactive', async () => {
    const form = createForm({
      initialValues: { user: { name: '' }, items: [1] },
      onSubmit: vi.fn(),
    })
    const cb = vi.fn()
    let watched: any
    let state: any
    let array: any
    const { app } = mount(() => {
      provideForm(form)
      return () =>
        h(
          defineComponent({
            setup() {
              watched = useWatch('user')
              useWatch('user.name', cb)
              state = useFormState()
              array = useFieldArray('items')
              return () => null
            },
          })
        )
    })

    form.setValue('user.name', 'x')
    expect(watched.value).toEqual({ name: 'x' })
    expect(cb).toHaveBeenCalledWith('x', '')
    expect(state.value.values.user.name).toBe('x')

    array.append(2)
    expect(array.fields.value).toHaveLength(2)

    app.unmount()
    form.setValue('user.name', 'y')
    expect(cb).toHaveBeenCalledTimes(1)
  })

  it('useField accepts an explicit form', () => {
    const form = createForm({ initialValues: { a: 1 }, onSubmit: vi.fn() })
    const scope = effectScope()
    const field = scope.run(() => useField('a', undefined, form))!
    field.setValue(2)
    expect(field.value.value).toBe(2)
    scope.stop()
  })

  it('useField setters, shouldUnregister cleanup and watch-all callbacks', () => {
    const form = createForm({ initialValues: { a: 1 }, shouldUnregister: true, onSubmit: vi.fn() })
    const all = vi.fn()
    let field: any
    const { app } = mount(() => {
      provideForm(form)
      return () =>
        h(
          defineComponent({
            setup() {
              field = useField('a', { required: true })
              useWatch(all as any)
              return () => null
            },
          })
        )
    })
    field.setValue(2)
    field.setTouched(true)
    field.setError('bad')
    expect(field.invalid.value).toBe(true)
    expect(field.touched.value).toBe(true)
    field.clearError()
    expect(field.error.value).toBeUndefined()
    expect(field.register().name).toBe('a')
    expect(all).toHaveBeenCalledWith({ a: 2 }, { a: 1 })

    expect(form.getPlugin<any>('field-registry').isRegistered('a')).toBe(true)
    app.unmount()
    expect(form.getPlugin<any>('field-registry').isRegistered('a')).toBe(false)
  })

  it('useForm and useField in the same component (examples/vue), and provideForm(useForm())', async () => {
    let field: any
    let child: any
    const Child = defineComponent({
      setup() {
        child = useField('email')
        return () => null
      },
    })
    const { app } = mount(() => {
      const form = useForm({ initialValues: { email: '' }, onSubmit: vi.fn() })
      provideForm(form)
      field = useField('email', { required: 'Req' })
      return () => h(Child)
    })
    field.setValue('a@b.c')
    expect(child.value.value).toBe('a@b.c')
    app.unmount()
  })
})
