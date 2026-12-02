/**
 * Submitting in Chromium under React 18 StrictMode: implicit submission with
 * Enter, the submit button, focusing and scrolling to the first error in a
 * laid-out page, and async validators racing under real timers.
 * Run with `npm run test:browser`.
 */
import { useState, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { afterEach, describe, expect, test } from 'vitest'
import { userEvent } from 'vitest/browser'
import { FormProvider, useField, useForm, type UseFormOptions } from '../../src/adapters/react'
import { createFocusManagerPlugin } from '../../src/plugins/optional'
import type { ValidationRules } from '../../src/types'
import { $, cleanup, frames, mount, sleep } from './harness'

afterEach(cleanup)

type Values = Record<string, string>

function Field({
  name,
  rules,
  before,
}: {
  name: string
  rules?: ValidationRules
  before?: ReactNode
}) {
  const { register, error, validating } = useField(name, rules)
  return (
    <div>
      {before}
      <input {...register()} id={name} />
      <output id={`${name}-error`}>{error ?? ''}</output>
      {validating && <span id={`${name}-validating`}>checking</span>}
    </div>
  )
}

let latest: ReturnType<typeof useForm<Values>> | null = null
const form = () => latest!

function TestForm({
  options,
  children,
  values,
}: {
  options: Partial<UseFormOptions<Values>>
  children: ReactNode
  values: Values
}) {
  const instance = useForm<Values>({ initialValues: values, onSubmit: () => {}, ...options })
  latest = instance
  return (
    <FormProvider form={instance}>
      <form onSubmit={(event) => void instance.handleSubmit(event)}>
        {children}
        <button type="submit" disabled={instance.formState.isSubmitting}>
          Send
        </button>
        <span id="submits">{instance.formState.submitCount}</span>
      </form>
    </FormProvider>
  )
}

const inViewport = (element: Element) => {
  const box = element.getBoundingClientRect()
  return box.top >= 0 && box.bottom <= window.innerHeight
}

describe('submitting', () => {
  test('Enter in a text field submits once, without navigating', async () => {
    const submitted: Values[] = []
    const { container } = mount(
      <TestForm
        values={{ user: '', pass: '' }}
        options={{ onSubmit: (values) => void submitted.push(values) }}
      >
        <Field name="user" />
        <Field name="pass" />
      </TestForm>
    )
    const marker = ((window as { marker?: number }).marker = Math.random())
    await userEvent.click($(container, '#user'))
    await userEvent.keyboard('alice{Tab}secret{Enter}')

    await expect.poll(() => submitted).toEqual([{ user: 'alice', pass: 'secret' }])
    expect($(container, '#submits').textContent).toBe('1')
    // Still the same document: the submit event was prevented.
    expect((window as { marker?: number }).marker).toBe(marker)
  })

  test('the submit button submits once even when clicked again while submitting', async () => {
    let calls = 0
    let finish: () => void = () => {}
    const { container } = mount(
      <TestForm
        values={{ user: 'bob' }}
        options={{
          onSubmit: () => {
            calls++
            return new Promise<void>((resolve) => (finish = resolve))
          },
        }}
      >
        <Field name="user" />
      </TestForm>
    )
    const button = $<HTMLButtonElement>(container, 'button')
    await userEvent.click(button)
    await expect.poll(() => button.disabled).toBe(true)
    // A second Enter while the first submit is still running
    await userEvent.click($(container, '#user'))
    await userEvent.keyboard('{Enter}')
    await sleep(20)
    expect(calls).toBe(1)

    finish()
    await expect.poll(() => button.disabled).toBe(false)
    expect(form().isSubmitSuccessful()).toBe(true)
    // The Enter during the submit was ignored, not counted.
    expect($(container, '#submits').textContent).toBe('1')
  })

  test('the first invalid field is focused and scrolled into view', async () => {
    const { container } = mount(
      <TestForm values={{ top: 'ok', far: '' }} options={{ shouldFocusError: true }}>
        <Field name="top" rules={{ required: 'Required' }} />
        <Field
          name="far"
          rules={{ required: 'Far is required' }}
          before={<div style={{ height: 2000 }} />}
        />
      </TestForm>
    )
    const far = $(container, '#far')
    expect(inViewport(far)).toBe(false)
    await userEvent.click($(container, '#top'))
    await userEvent.keyboard('{Enter}')

    await expect.poll(() => document.activeElement).toBe(far)
    expect($(container, '#far-error').textContent).toBe('Far is required')
    await expect.poll(() => inViewport(far), { timeout: 3000 }).toBe(true)
  })

  test('the first error on screen is focused, also when a field above registered later', async () => {
    let showExtra: (show: boolean) => void = () => {}
    function Extra() {
      const [visible, setVisible] = useState(false)
      showExtra = setVisible
      return visible ? <Field name="coupon" rules={{ required: 'Coupon is required' }} /> : null
    }
    const { container } = mount(
      <TestForm values={{ coupon: '', email: '' }} options={{ shouldFocusError: true }}>
        <Extra />
        <Field name="email" rules={{ required: 'Email is required' }} />
      </TestForm>
    )
    flushSync(() => showExtra(true))
    await frames(1)
    await form().handleSubmit()

    expect($(container, '#coupon-error').textContent).toBe('Coupon is required')
    expect($(container, '#email-error').textContent).toBe('Email is required')
    expect(document.activeElement).toBe($(container, '#coupon'))
  })

  test('the focus manager plugin focuses and scrolls to the first error on submit', async () => {
    const { container } = mount(
      <TestForm
        values={{ a: '', b: '' }}
        options={{
          plugins: [createFocusManagerPlugin({ scrollBehavior: 'instant', scrollBlock: 'start' })],
        }}
      >
        <Field name="a" rules={{}} before={<div style={{ height: 1500 }} />} />
        <Field
          name="b"
          rules={{ required: 'B is required' }}
          before={<div style={{ height: 1500 }} />}
        />
        <div style={{ height: 1500 }} />
      </TestForm>
    )
    await form().handleSubmit()
    const b = $(container, '#b')
    expect(document.activeElement).toBe(b)
    await frames(2)
    expect(Math.round(b.getBoundingClientRect().top)).toBe(0)
  })
})

describe('async validation under real timers', () => {
  test('a slow result for an older value never overwrites the newer one', async () => {
    const aborted: string[] = []
    const { container } = mount(
      <TestForm values={{ username: '' }} options={{ mode: 'onChange' }}>
        <Field
          name="username"
          rules={{
            validate: (value: string, _values, signal) =>
              new Promise((resolve) => {
                signal?.addEventListener('abort', () => aborted.push(value))
                // Shorter names take longer to check
                setTimeout(
                  () => resolve(value === 'taken' || value.length < 5 ? 'Unavailable' : true),
                  400 - value.length * 60
                )
              }),
          }}
        />
      </TestForm>
    )
    await userEvent.click($(container, '#username'))
    await userEvent.keyboard('alice')
    await expect.poll(() => container.querySelector('#username-validating')).not.toBeNull()
    await expect
      .poll(() => container.querySelector('#username-validating'), { timeout: 2000 })
      .toBeNull()
    // Every older check was aborted; 'alice' (checked last, answered first) wins.
    expect(aborted).toEqual(['a', 'al', 'ali', 'alic'])
    await sleep(400)
    expect($(container, '#username-error').textContent).toBe('')
    expect(form().isValid()).toBe(true)
  })

  test('submitting while a check is pending waits for it and submits only valid values', async () => {
    const submitted: Values[] = []
    const errors: unknown[] = []
    const { container } = mount(
      <TestForm
        values={{ username: '' }}
        options={{
          mode: 'onChange',
          onSubmit: (values) => void submitted.push(values),
          onError: (e) => void errors.push(e),
        }}
      >
        <Field
          name="username"
          rules={{
            validate: (value: string) =>
              new Promise((resolve) =>
                setTimeout(() => resolve(value === 'taken' ? 'Taken' : true), 150)
              ),
          }}
        />
      </TestForm>
    )
    await userEvent.click($(container, '#username'))
    await userEvent.keyboard('taken{Enter}')
    await expect.poll(() => errors.length, { timeout: 2000 }).toBe(1)
    expect(submitted).toEqual([])
    expect($(container, '#username-error').textContent).toBe('Taken')

    await userEvent.keyboard('{Backspace}{Backspace}{Backspace}{Backspace}{Backspace}free{Enter}')
    await expect.poll(() => submitted, { timeout: 2000 }).toEqual([{ username: 'free' }])
    expect($(container, '#username-error').textContent).toBe('')
  })
})
