import { get } from 'svelte/store'
import { createFormStore, fieldStore, formState } from '@/adapters/svelte'
import { createForm } from '@/create-form'

describe('Svelte adapter', () => {
  it('createFormStore follows values, errors, touched, submit and reset', async () => {
    const store = createFormStore({ initialValues: { email: '' }, onSubmit: vi.fn() })
    const seen: any[] = []
    const unsubscribe = store.subscribe((s) => seen.push(s))

    store.register('email', { required: 'Req' })
    store.setValue('email', 'a')
    expect(get(store).values.email).toBe('a')

    store.setValue('email', '')
    await store.submit()
    expect(get(store).errors).toEqual({ email: 'Req' })
    expect(get(store).touched).toEqual({ email: true })
    expect(get(store).submitCount).toBe(1)
    expect(get(store).isSubmitting).toBe(false)

    store.setError('email', 'Server says no')
    expect(get(store).errors).toEqual({ email: 'Server says no' })

    store.reset()
    expect(get(store).errors).toEqual({})
    expect(seen.length).toBeGreaterThan(3)
    unsubscribe()
    store.destroy()
  })

  it('fieldStore only emits when its field changes and stops listening when unsubscribed', () => {
    const form = createForm({ initialValues: { a: '', b: '' }, onSubmit: vi.fn() })
    const field = fieldStore(form, 'a', { required: true })
    const values: any[] = []
    const unsubscribe = field.subscribe((v) => values.push(v.value))
    form.setValue('b', 'x')
    form.setValue('a', 'y')
    expect(values).toEqual(['', 'y'])
    unsubscribe()
    form.setValue('a', 'z')
    expect(values).toEqual(['', 'y'])
    expect(get(field).value).toBe('z')
  })

  it('formState reflects state changes', () => {
    const form = createForm({ initialValues: { a: 1 }, onSubmit: vi.fn() })
    const state = formState(form)
    const unsubscribe = state.subscribe(() => {})
    form.setValue('a', 2)
    expect(get(state).values.a).toBe(2)
    unsubscribe()
  })

  it('fieldStore setters and form store helpers', () => {
    const store = createFormStore({
      initialValues: { a: '', items: [] as number[] },
      onSubmit: vi.fn(),
    })
    const field = fieldStore((store as any).form, 'a')
    field.setValue('x')
    field.setTouched(true)
    field.setError('bad')
    expect(get(field)).toMatchObject({ value: 'x', touched: true, error: 'bad' })
    field.clearError()
    expect(get(field).error).toBeUndefined()
    expect(field.register().name).toBe('a')

    store.setValues({ a: 'y' })
    expect(store.getValues().a).toBe('y')
    store.useFieldArray('items').append(1)
    expect(get(store).values.items).toEqual([1])
    store.clearErrors()
    expect(get(store).errors).toEqual({})
    void store.handleSubmit()
    store.destroy()
  })
})
