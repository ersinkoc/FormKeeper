/**
 * Regression tests for bugs present in 1.2.2, found by the real-browser suite
 * (tests/browser); each one failed before the fix
 */
import { StrictMode, useState } from 'react'
import { act, render } from '@testing-library/react'
import { createForm } from '@/create-form'
import type { Plugin } from '@/types'
import { FormProvider, useField, useForm, type UseFormReturn } from '@/adapters/react'
import { createFocusManagerPlugin } from '@/plugins/optional/focus-manager'

const flush = () => new Promise((resolve) => setTimeout(resolve, 5))

function composingForm(mode: 'onChange' | 'onSubmit' = 'onChange') {
  const seen: string[] = []
  const form = createForm<{ name: string }>({
    initialValues: { name: '' },
    onSubmit: () => {},
    mode,
  })
  const registration = form.register('name', {
    validate: (value: string) => {
      seen.push(value)
      return value.length >= 3 || 'Too short'
    },
  })
  const input = document.createElement('input')
  document.body.append(input)
  /** An input event as the browser sends it, with the value it carries */
  const type = (value: string, isComposing: boolean) => {
    input.value = value
    const event = new InputEvent('input', { isComposing })
    Object.defineProperty(event, 'target', { value: input })
    registration.onChange(event)
  }
  return { form, seen, input, type }
}

describe('IME composition', () => {
  afterEach(() => document.body.replaceChildren())

  it('does not validate the text being composed (Chrome: no input event after compositionend)', async () => {
    const { form, seen, input, type } = composingForm()
    type('k', true)
    type('か', true)
    type('かな', true)
    type('仮名', true)
    await flush()
    expect(form.getValues().name).toBe('仮名')
    expect(seen).toEqual([])
    expect(form.getError('name')).toBeUndefined()

    input.dispatchEvent(new CompositionEvent('compositionend', { data: '仮名' }))
    await flush()
    expect(seen).toEqual(['仮名'])
    expect(form.getError('name')).toBe('Too short')

    // Regular typing validates per change again
    type('仮名x', false)
    await flush()
    expect(seen).toEqual(['仮名', '仮名x'])
    expect(form.getError('name')).toBeUndefined()
  })

  it('validates once when an input event follows compositionend (Firefox)', async () => {
    const { seen, input, type } = composingForm()
    type('かな', true)
    input.dispatchEvent(new CompositionEvent('compositionend', { data: 'かな' }))
    type('かな', false)
    await flush()
    expect(seen).toEqual(['かな'])
  })

  it('keeps the form mode: committing in onSubmit mode does not validate', async () => {
    const { form, seen, input, type } = composingForm('onSubmit')
    type('かな', true)
    input.dispatchEvent(new CompositionEvent('compositionend', { data: 'かな' }))
    await flush()
    expect(seen).toEqual([])
    expect(form.getValues().name).toBe('かな')
  })
})

describe('focusing the first error', () => {
  afterEach(() => document.body.replaceChildren())

  /** Two invalid fields; `late` is registered last but placed first in the page */
  function lateFieldAbove(plugins: Plugin<any>[] = []) {
    const form = createForm<{ email: string; late: string }>({
      initialValues: { email: '', late: '' },
      onSubmit: () => {},
      shouldFocusError: plugins.length === 0,
      plugins,
    })
    const email = document.createElement('input')
    const late = document.createElement('input')
    document.body.append(late, email)
    form.register('email', { required: 'Email is required' }).ref(email)
    form.register('late', { required: 'Late is required' }).ref(late)
    return { form, email, late }
  }

  it('shouldFocusError focuses the invalid field that comes first in the document', async () => {
    const { form, late } = lateFieldAbove()
    await form.submit()
    expect(form.getError('email')).toBe('Email is required')
    expect(document.activeElement).toBe(late)
  })

  it('the focus manager does the same', async () => {
    const { form, late } = lateFieldAbove([createFocusManagerPlugin({ scrollToField: false })])
    await form.submit()
    expect(document.activeElement).toBe(late)
  })

  it('skips errors of fields without an element', async () => {
    const form = createForm<{ hidden: string; shown: string }>({
      initialValues: { hidden: '', shown: '' },
      onSubmit: () => {},
      shouldFocusError: true,
    })
    const shown = document.createElement('input')
    document.body.append(shown)
    form.register('hidden', { required: true })
    form.register('shown', { required: true }).ref(shown)
    await form.submit()
    expect(document.activeElement).toBe(shown)
  })
})

describe('React StrictMode with shouldUnregister', () => {
  it("keeps the field's element after the simulated unmount (setFocus)", async () => {
    let form: UseFormReturn<{ code: string }> | null = null
    function Code() {
      const { register } = useField('code', { required: 'Code is required' })
      return <input {...register()} data-testid="code" />
    }
    function Form() {
      form = useForm<{ code: string }>({
        initialValues: { code: '' },
        shouldUnregister: true,
        shouldFocusError: true,
        onSubmit: () => {},
      })
      return (
        <FormProvider form={form}>
          <Code />
        </FormProvider>
      )
    }
    const { getByTestId, unmount } = render(
      <StrictMode>
        <Form />
      </StrictMode>
    )
    await act(flush)
    expect(
      form!
        .getPlugin<{ isRegistered(name: string): boolean }>('field-registry')!
        .isRegistered('code')
    ).toBe(true)
    form!.setFocus('code')
    expect(document.activeElement).toBe(getByTestId('code'))
    unmount()
  })

  it('still unregisters a field that really unmounts', async () => {
    let form: UseFormReturn<{ a: string }> | null = null
    let hide: () => void = () => {}
    function A() {
      const { register } = useField('a')
      return <input {...register()} />
    }
    function Form() {
      form = useForm<{ a: string }>({
        initialValues: { a: '' },
        shouldUnregister: true,
        onSubmit: () => {},
      })
      const [shown, setShown] = useState(true)
      hide = () => setShown(false)
      return <FormProvider form={form}>{shown && <A />}</FormProvider>
    }
    render(
      <StrictMode>
        <Form />
      </StrictMode>
    )
    const registry = () =>
      form!.getPlugin<{ isRegistered(name: string): boolean }>('field-registry')!
    expect(registry().isRegistered('a')).toBe(true)
    act(() => hide())
    await act(flush)
    expect(registry().isRegistered('a')).toBe(false)
  })
})
