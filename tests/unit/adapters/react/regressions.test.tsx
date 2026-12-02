import { StrictMode, useRef, type ReactNode } from 'react'
import { render, renderHook, act, fireEvent, screen, waitFor } from '@testing-library/react'
import { useForm } from '@/adapters/react/use-form'
import { FormProvider } from '@/adapters/react/context'
import { useField } from '@/adapters/react/use-field'
import { useFieldArray } from '@/adapters/react/use-field-array'
import { useFormState } from '@/adapters/react/use-form-state'
import { useWatch } from '@/adapters/react/use-watch'
import { Controller } from '@/adapters/react/controller'
import { createForm, type Form } from '@/create-form'

function withForm(form: Form<any>, strict = false) {
  return ({ children }: { children: ReactNode }) =>
    strict ? (
      <StrictMode>
        <FormProvider form={form}>{children}</FormProvider>
      </StrictMode>
    ) : (
      <FormProvider form={form}>{children}</FormProvider>
    )
}

describe('React adapter regressions', () => {
  it('useForm keeps working under StrictMode (no destroy on the simulated unmount)', async () => {
    const onSubmit = vi.fn()
    const { result } = renderHook(() => useForm({ initialValues: { email: '' }, onSubmit }), {
      wrapper: StrictMode,
    })

    act(() => {
      result.current.register('email', { required: 'Required' })
      result.current.setValue('email', 'a@b.c')
    })

    expect(result.current.formState.values.email).toBe('a@b.c')
    await act(async () => {
      await result.current.submit()
    })
    expect(onSubmit).toHaveBeenCalledWith({ email: 'a@b.c' })
  })

  it('useForm destroys the form after a real unmount', async () => {
    const { result, unmount } = renderHook(() =>
      useForm({ initialValues: { a: '' }, onSubmit: vi.fn() })
    )
    const form = result.current
    unmount()
    await Promise.resolve()
    expect(form.listPlugins()).toEqual([])
  })

  it('useForm formState re-renders with a new values object on change', () => {
    let renders = 0
    const { result } = renderHook(() => {
      renders++
      return useForm({ initialValues: { email: '' }, onSubmit: vi.fn() })
    })
    const before = result.current.formState.values
    const rendersBefore = renders

    act(() => {
      result.current.setValue('email', 'x')
    })

    expect(renders).toBeGreaterThan(rendersBefore)
    expect(result.current.formState.values).not.toBe(before)
    expect(before.email).toBe('')
    expect(result.current.formState.values.email).toBe('x')
    expect(result.current.formState.dirty).toEqual({ email: true })
  })

  it('useFormState returns a cached snapshot and updates on change', () => {
    const form = createForm({ initialValues: { a: '' }, onSubmit: vi.fn() })
    const { result } = renderHook(() => useFormState(), { wrapper: withForm(form) })

    expect(result.current.values.a).toBe('')
    act(() => {
      form.setValue('a', 'x')
    })
    expect(result.current.values.a).toBe('x')
  })

  it('useFormState with select returns only the selected keys', () => {
    const form = createForm({ initialValues: { a: '' }, onSubmit: vi.fn() })
    const { result } = renderHook(() => useFormState({ select: ['isValid', 'values'] }), {
      wrapper: withForm(form),
    })
    expect(Object.keys(result.current).sort()).toEqual(['isValid', 'values'])
    act(() => {
      form.setError('a', 'bad')
    })
    expect(result.current.isValid).toBe(false)
  })

  it('README example: typing into {...register()} updates values and blur marks touched', async () => {
    const onSubmit = vi.fn()
    const form = createForm({ initialValues: { email: '' }, onSubmit })

    function EmailField() {
      const { register, error, touched, value } = useField('email', {
        required: 'Email is required',
      })
      return (
        <div>
          <input data-testid="email" {...register()} />
          <span data-testid="value">{value}</span>
          {touched && error && <span data-testid="error">{error}</span>}
        </div>
      )
    }

    render(<EmailField />, { wrapper: withForm(form) })

    await act(async () => {
      await form.submit()
    })
    expect(screen.getByTestId('error').textContent).toBe('Email is required')

    fireEvent.change(screen.getByTestId('email'), { target: { value: 'a@b.c' } })
    fireEvent.blur(screen.getByTestId('email'))

    expect(form.getValues().email).toBe('a@b.c')
    expect(screen.getByTestId('value').textContent).toBe('a@b.c')
    expect(form.isTouched('email')).toBe(true)

    await act(async () => {
      await form.submit()
    })
    expect(onSubmit).toHaveBeenCalledWith({ email: 'a@b.c' })
  })

  it('useField shows onBlur-mode validation errors without an unrelated re-render', async () => {
    const form = createForm({ initialValues: { name: '' }, mode: 'onBlur', onSubmit: vi.fn() })

    function NameField() {
      const { register, error } = useField('name', { required: 'Name is required' })
      return (
        <div>
          <input data-testid="name" {...register()} />
          <span data-testid="error">{error ?? ''}</span>
        </div>
      )
    }

    render(<NameField />, { wrapper: withForm(form) })
    fireEvent.blur(screen.getByTestId('name'))

    await waitFor(() => {
      expect(screen.getByTestId('error').textContent).toBe('Name is required')
    })
  })

  it('useField only re-renders when its own field changes', () => {
    const form = createForm({ initialValues: { a: '', b: '' }, onSubmit: vi.fn() })
    let renders = 0
    renderHook(
      () => {
        renders++
        return useField('a')
      },
      { wrapper: withForm(form) }
    )
    const base = renders
    act(() => {
      form.setValue('b', 'x')
    })
    expect(renders).toBe(base)
    act(() => {
      form.setValue('a', 'x')
    })
    expect(renders).toBe(base + 1)
  })

  it('useFieldArray re-renders after append/remove', () => {
    const form = createForm({ initialValues: { items: [{ n: 'a' }] }, onSubmit: vi.fn() })
    const { result } = renderHook(() => useFieldArray('items'), { wrapper: withForm(form) })

    expect(result.current.fields).toHaveLength(1)
    act(() => {
      result.current.append({ n: 'b' })
    })
    expect(result.current.fields).toHaveLength(2)
    act(() => {
      result.current.remove(0)
    })
    expect(result.current.fields).toHaveLength(1)
    expect(result.current.fields[0]!.n).toBe('b')

    act(() => {
      form.reset()
    })
    expect(result.current.fields).toHaveLength(1)
    expect(result.current.fields[0]!.n).toBe('a')
  })

  it('useFieldArray keeps ids stable across re-renders', () => {
    const form = createForm({
      initialValues: { items: [{ n: 'a' }, { n: 'b' }] },
      onSubmit: vi.fn(),
    })
    const { result, rerender } = renderHook(() => useFieldArray('items'), {
      wrapper: withForm(form),
    })
    const ids = result.current.fields.map((f) => f.id)
    rerender()
    expect(result.current.fields.map((f) => f.id)).toEqual(ids)
    act(() => {
      result.current.swap(0, 1)
    })
    expect(result.current.fields.map((f) => f.id)).toEqual([ids[1], ids[0]])
  })

  it('useWatch(name) updates when a nested child changes', () => {
    const form = createForm({ initialValues: { user: { name: '' } }, onSubmit: vi.fn() })
    const { result } = renderHook(() => useWatch('user'), { wrapper: withForm(form) })
    act(() => {
      form.setValue('user.name', 'Ada')
    })
    expect(result.current).toEqual({ name: 'Ada' })
  })

  it('useWatch() returns all values and updates on reset', () => {
    const form = createForm({ initialValues: { a: 1 }, onSubmit: vi.fn() })
    const { result } = renderHook(() => useWatch(), { wrapper: withForm(form) })
    act(() => {
      form.setValue('a', 2)
    })
    expect(result.current).toEqual({ a: 2 })
    act(() => {
      form.reset()
    })
    expect(result.current).toEqual({ a: 1 })
  })

  it('useWatch with callbacks subscribes and unsubscribes', () => {
    const form = createForm({ initialValues: { a: 1 }, onSubmit: vi.fn() })
    const named = vi.fn()
    const all = vi.fn()
    const { unmount } = renderHook(
      () => {
        useWatch('a', named)
        useWatch(all as any)
      },
      { wrapper: withForm(form) }
    )
    act(() => {
      form.setValue('a', 2)
    })
    expect(named).toHaveBeenCalledWith(2, 1)
    expect(all).toHaveBeenCalledWith({ a: 2 }, { a: 1 })
    unmount()
    form.setValue('a', 3)
    expect(named).toHaveBeenCalledTimes(1)
  })

  it('Controller wires blur (validation in onBlur mode) and change', async () => {
    const form = createForm({ initialValues: { qty: 0 }, mode: 'onBlur', onSubmit: vi.fn() })
    render(
      <Controller
        name="qty"
        rules={{ min: { value: 1, message: 'At least one' } }}
        render={({ field, fieldState }) => (
          <div>
            <input
              data-testid="qty"
              value={field.value}
              onChange={(e) => field.onChange(Number(e.target.value))}
              onBlur={field.onBlur}
              ref={field.ref}
            />
            <span data-testid="err">{fieldState.error ?? ''}</span>
          </div>
        )}
      />,
      { wrapper: withForm(form) }
    )
    fireEvent.blur(screen.getByTestId('qty'))
    await waitFor(() => expect(screen.getByTestId('err').textContent).toBe('At least one'))
    expect(form.isTouched('qty')).toBe(true)

    fireEvent.change(screen.getByTestId('qty'), { target: { value: '3' } })
    expect(form.getValues().qty).toBe(3)
    fireEvent.blur(screen.getByTestId('qty'))
    await waitFor(() => expect(screen.getByTestId('err').textContent).toBe(''))
  })

  it('register ref enables setFocus and focus-on-error', async () => {
    const form = createForm({
      initialValues: { a: '' },
      shouldFocusError: true,
      onSubmit: vi.fn(),
    })
    function Field() {
      const { register } = useField('a', { required: true })
      const r = useRef(register())
      return <input data-testid="a" {...r.current} />
    }
    render(<Field />, { wrapper: withForm(form) })
    await act(async () => {
      await form.submit()
    })
    expect(document.activeElement).toBe(screen.getByTestId('a'))
  })

  it('useField works under StrictMode with shouldUnregister', async () => {
    const form = createForm({
      initialValues: { a: '' },
      shouldUnregister: true,
      onSubmit: vi.fn(),
    })
    const { unmount } = renderHook(() => useField('a', { required: 'Req' }), {
      wrapper: withForm(form, true),
    })
    expect(await form.validate()).toBe(false)
    unmount()
    expect(await form.validate()).toBe(true)
  })

  it('useForm calls the latest onSubmit / onError / validate (no stale closures)', async () => {
    const calls: string[] = []
    const { result, rerender } = renderHook(
      ({ tag }: { tag: string }) =>
        useForm({
          initialValues: { a: '' },
          validate: (v) => (v.a ? {} : { a: `required-${tag}` }),
          onError: () => calls.push(`error-${tag}`),
          onSubmit: () => {
            calls.push(`submit-${tag}`)
          },
        }),
      { initialProps: { tag: 'first' } }
    )
    rerender({ tag: 'second' })
    await act(async () => {
      await result.current.submit()
    })
    expect(result.current.getError('a')).toBe('required-second')
    act(() => {
      result.current.setValue('a', 'x')
    })
    await act(async () => {
      await result.current.submit()
    })
    expect(calls).toEqual(['error-second', 'submit-second'])
  })

  it('useField setters and useFormContext outside a provider', () => {
    const form = createForm({ initialValues: { a: '' }, onSubmit: vi.fn() })
    const { result } = renderHook(() => useField('a'), { wrapper: withForm(form) })
    act(() => {
      result.current.setValue('v')
      result.current.setTouched(true)
      result.current.setError('bad')
    })
    expect(result.current.value).toBe('v')
    expect(result.current.touched).toBe(true)
    expect(result.current.invalid).toBe(true)
    act(() => {
      result.current.clearError()
    })
    expect(result.current.error).toBeUndefined()

    expect(() => renderHook(() => useField('a'))).toThrow(
      'useFormContext must be used within a FormProvider'
    )
  })
})
