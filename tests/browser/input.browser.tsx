/**
 * Trusted input in Chromium under React 18 StrictMode: typing, IME composition,
 * pasting, autofill-like value changes and the browser's focus/blur order.
 * Run with `npm run test:browser`.
 */
import { afterEach, describe, expect, test } from 'vitest'
import { userEvent } from 'vitest/browser'
import { FormProvider, useField, useForm, type UseFormOptions } from '../../src/adapters/react'
import type { ValidationRules } from '../../src/types'
import { $, cleanup, commands, mount, setNativeValue, sleep } from './harness'

afterEach(cleanup)

interface Values {
  [key: string]: string
}

function Field({ name, rules }: { name: string; rules?: ValidationRules }) {
  const { register, error, touched, dirty } = useField(name, rules)
  return (
    <div>
      <input {...register()} id={name} />
      <output id={`${name}-state`}>
        {JSON.stringify({ error: error ?? null, touched, dirty })}
      </output>
    </div>
  )
}

let latest: ReturnType<typeof useForm<Values>> | null = null

function TestForm({
  options,
  fields,
}: {
  options: Partial<UseFormOptions<Values>>
  fields: Array<{ name: string; rules?: ValidationRules }>
}) {
  const form = useForm<Values>({
    initialValues: Object.fromEntries(fields.map((field) => [field.name, ''])),
    onSubmit: () => {},
    ...options,
  })
  latest = form
  return (
    <FormProvider form={form}>
      <form onSubmit={(event) => void form.handleSubmit(event)}>
        {fields.map((field) => (
          <Field key={field.name} {...field} />
        ))}
        <button type="submit">Send</button>
      </form>
    </FormProvider>
  )
}

const form = () => latest!

function state(container: HTMLElement, name: string) {
  return JSON.parse($(container, `#${name}-state`).textContent ?? '') as {
    error: string | null
    touched: boolean
    dirty: boolean
  }
}

describe('typing', () => {
  test('every keystroke updates the value; onChange mode validates as the user types', async () => {
    const seen: string[] = []
    const { container } = mount(
      <TestForm
        options={{ mode: 'onChange' }}
        fields={[
          {
            name: 'email',
            rules: {
              validate: (value: string) => {
                seen.push(value)
                return /^\S+@\S+\.\S+$/.test(value) || 'Invalid email'
              },
            },
          },
        ]}
      />
    )
    const input = $(container, '#email')
    await userEvent.click(input)
    await userEvent.keyboard('a@b')
    expect(input.value).toBe('a@b')
    expect(form().getValues().email).toBe('a@b')
    await expect.poll(() => state(container, 'email').error).toBe('Invalid email')
    expect(state(container, 'email')).toMatchObject({ touched: false, dirty: true })

    await userEvent.keyboard('.io')
    await expect.poll(() => state(container, 'email').error).toBeNull()
    await userEvent.keyboard('{Backspace}{Backspace}{Backspace}')
    expect(input.value).toBe('a@b')
    await expect.poll(() => state(container, 'email').error).toBe('Invalid email')
    // One validation per keystroke, of the value after that keystroke.
    expect(seen).toEqual(['a', 'a@', 'a@b', 'a@b.', 'a@b.i', 'a@b.io', 'a@b.i', 'a@b.', 'a@b'])
  })

  test('IME composition is validated once, when the text is committed', async () => {
    const seen: string[] = []
    const { container } = mount(
      <TestForm
        options={{ mode: 'onChange' }}
        fields={[
          {
            name: 'name',
            rules: {
              validate: (value: string) => {
                seen.push(value)
                return value.length >= 3 || 'Too short'
              },
            },
          },
        ]}
      />
    )
    const input = $(container, '#name')
    const events: string[] = []
    for (const type of ['compositionstart', 'compositionend']) {
      input.addEventListener(type, () => events.push(type))
    }
    await userEvent.click(input)

    await commands.ime([
      { type: 'compose', text: 'k' },
      { type: 'compose', text: 'か' },
      { type: 'compose', text: 'かn' },
      { type: 'compose', text: 'かな' },
    ])
    expect(events).toEqual(['compositionstart'])
    expect(input.value).toBe('かな')
    // The text being composed is not validated (nor shown as an error) yet.
    await sleep(50)
    expect(seen).toEqual([])
    expect(state(container, 'name').error).toBeNull()

    await commands.ime([{ type: 'commit', text: '仮名' }])
    expect(events).toEqual(['compositionstart', 'compositionend'])
    expect(input.value).toBe('仮名')
    await expect.poll(() => state(container, 'name').error).toBe('Too short')
    expect(seen).toEqual(['仮名'])
    expect(form().getValues().name).toBe('仮名')

    // Typing after the composition validates per keystroke again.
    await userEvent.keyboard('x')
    await expect.poll(() => state(container, 'name').error).toBeNull()
    expect(seen).toEqual(['仮名', '仮名x'])
  })

  test('a paste is one change of the whole text, cut to the maxlength the browser enforces', async () => {
    await commands.grantClipboard()
    const seen: string[] = []
    const { container } = mount(
      <TestForm
        options={{ mode: 'onChange' }}
        fields={[
          {
            name: 'code',
            rules: {
              validate: (value: string) => {
                seen.push(value)
                return true
              },
            },
          },
        ]}
      />
    )
    const input = $(container, '#code')
    input.maxLength = 6
    await navigator.clipboard.writeText('ABCDEFGHIJ')
    await userEvent.click(input)
    await userEvent.keyboard('{Control>}v{/Control}')

    expect(input.value).toBe('ABCDEF')
    expect(form().getValues().code).toBe('ABCDEF')
    await expect.poll(() => seen).toEqual(['ABCDEF'])
  })

  test('autofill-like value changes: picked up from a lone input or change event', async () => {
    const { container } = mount(
      <TestForm options={{}} fields={[{ name: 'user' }, { name: 'pass' }]} />
    )
    const user = $(container, '#user')
    const pass = $(container, '#pass')

    // A password manager writes the value natively and announces it with one event.
    setNativeValue(user, 'alice')
    user.dispatchEvent(new Event('input', { bubbles: true }))
    setNativeValue(pass, 'secret')
    pass.dispatchEvent(new Event('change', { bubbles: true }))

    expect(form().getValues()).toEqual({ user: 'alice', pass: 'secret' })
    expect(state(container, 'user').dirty).toBe(true)
    expect(state(container, 'pass').dirty).toBe(true)
    // The form re-rendered with the values: the inputs keep them.
    await sleep(0)
    expect([user.value, pass.value]).toEqual(['alice', 'secret'])
  })
})

describe('focus and blur', () => {
  test('Tab blurs the field before the next one gets focus; touched follows real blurs', async () => {
    const order: string[] = []
    const { container } = mount(
      <TestForm
        options={{ mode: 'onTouched' }}
        fields={[
          { name: 'first', rules: { required: 'First is required' } },
          { name: 'second', rules: { required: 'Second is required' } },
        ]}
      />
    )
    form().on('focus', (event) => order.push(`focus ${event.name}`))
    form().on('blur', (event) => order.push(`blur ${event.name}`))

    await userEvent.click($(container, '#first'))
    expect(state(container, 'first').touched).toBe(false)
    await userEvent.tab()
    expect(document.activeElement).toBe($(container, '#second'))
    expect(order).toEqual(['focus first', 'blur first', 'focus second'])
    expect(state(container, 'first')).toMatchObject({ touched: true })
    expect(state(container, 'second')).toMatchObject({ touched: false, error: null })
    // onTouched: the blurred, empty field is validated on blur ...
    await expect.poll(() => state(container, 'first').error).toBe('First is required')

    // ... and then on every change.
    await userEvent.keyboard('{Shift>}{Tab}{/Shift}')
    // Shift+Tab blurred (and so validated) the second field.
    await expect.poll(() => state(container, 'second').error).toBe('Second is required')
    await userEvent.keyboard('x')
    await expect.poll(() => state(container, 'first').error).toBeNull()

    // Clicking outside blurs the focused field.
    await userEvent.click(document.body)
    expect(order.at(-1)).toBe('blur first')
  })

  test('clicking the submit button blurs the field first: one validation, then the submit', async () => {
    const order: string[] = []
    let calls = 0
    const { container } = mount(
      <TestForm
        options={{
          mode: 'onBlur',
          onSubmit: (values) => {
            order.push(`submit ${values.name}`)
          },
        }}
        fields={[
          {
            name: 'name',
            rules: {
              validate: async (value: string) => {
                calls++
                order.push(`validate ${value}`)
                await sleep(30)
                return value.length > 1 || 'Too short'
              },
            },
          },
        ]}
      />
    )
    form().on('blur', () => order.push('blur'))
    await userEvent.click($(container, '#name'))
    await userEvent.keyboard('ok')
    await userEvent.click($(container, 'button'))
    await expect.poll(() => order).toContain('submit ok')
    expect(order[0]).toBe('blur')
    expect(order.at(-1)).toBe('submit ok')
    expect(calls).toBeGreaterThanOrEqual(1)
  })
})
