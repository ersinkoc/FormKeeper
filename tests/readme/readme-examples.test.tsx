/**
 * README examples, verbatim. The "React" and "Vanilla JS" Quick Start blocks are
 * reproduced below between `README` markers (imports omitted: they are hoisted to the
 * top of this file and point at the package source) and run in jsdom. Both submit with
 * `api.login(values)`; `api` is a stub declared before each block that records the
 * values. The README has no Vue or Svelte example.
 *
 * The drift guard at the bottom fails when the README changes without this file, and
 * checks that every name a README block imports is exported by its entry point.
 */
/* eslint-disable @typescript-eslint/no-misused-promises -- the README passes the async form.handleSubmit to onSubmit, as src/create-form.ts documents */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { createForm } from '@/index'
import { useForm, useField, FormProvider } from '@/adapters/react'

afterEach(() => {
  cleanup()
  document.body.innerHTML = ''
})

const flush = () => act(() => new Promise<void>((done) => setTimeout(done, 5)))

/** Stands in for the README's backend client. */
function stubApi() {
  const logins: unknown[] = []
  return { logins, api: { login: async (values: unknown) => void logins.push(values) } }
}

describe('README examples', () => {
  it('Quick Start: React', async () => {
    const { api, logins } = stubApi()
    // README:begin
    function LoginForm() {
      const form = useForm({
        initialValues: { email: '', password: '' },
        onSubmit: async (values) => {
          await api.login(values)
        },
      })

      return (
        <FormProvider form={form}>
          <form onSubmit={form.handleSubmit}>
            <EmailField />
            <PasswordField />
            <button type="submit" disabled={form.formState.isSubmitting}>
              Login
            </button>
          </form>
        </FormProvider>
      )
    }

    function EmailField() {
      const { register, error, touched } = useField('email', {
        required: 'Email is required',
        pattern: { value: /^\S+@\S+$/, message: 'Invalid email' },
      })

      return (
        <div>
          <input {...register()} type="email" />
          {touched && error && <span>{error}</span>}
        </div>
      )
    }

    function PasswordField() {
      const { register, error, touched } = useField('password', {
        required: 'Password is required',
        minLength: { value: 8, message: 'At least 8 characters' },
      })

      return (
        <div>
          <input {...register()} type="password" />
          {touched && error && <span>{error}</span>}
        </div>
      )
    }
    // README:end
    const { container } = render(<LoginForm />)
    const email = container.querySelector<HTMLInputElement>('input[type="email"]')!
    const password = container.querySelector<HTMLInputElement>('input[type="password"]')!

    // Submitting the empty form shows both required messages and does not log in
    fireEvent.submit(container.querySelector('form')!)
    await flush()
    expect(screen.getByText('Email is required')).toBeTruthy()
    expect(screen.getByText('Password is required')).toBeTruthy()
    expect(logins).toEqual([])

    fireEvent.change(email, { target: { value: 'ada' } })
    fireEvent.blur(email)
    fireEvent.change(password, { target: { value: 'short' } })
    fireEvent.blur(password)
    fireEvent.submit(container.querySelector('form')!)
    await flush()
    expect(screen.getByText('Invalid email')).toBeTruthy()
    expect(screen.getByText('At least 8 characters')).toBeTruthy()
    expect(logins).toEqual([])

    fireEvent.change(email, { target: { value: 'ada@example.com' } })
    fireEvent.change(password, { target: { value: 'correct horse' } })
    fireEvent.click(screen.getByText('Login'))
    await flush()
    expect(logins).toEqual([{ email: 'ada@example.com', password: 'correct horse' }])
    expect(container.querySelectorAll('span')).toHaveLength(0)
    expect(screen.getByText<HTMLButtonElement>('Login').disabled).toBe(false)
  })

  it('Quick Start: Vanilla JS', async () => {
    document.body.innerHTML = '<form><input id="email" /><button type="submit">Login</button></form>'
    const { api, logins } = stubApi()
    // README:begin
    const form = createForm({
      initialValues: { email: '', password: '' },
      onSubmit: async (values) => {
        await api.login(values)
      },
    })

    const emailInput = document.querySelector<HTMLInputElement>('#email')!
    const { onChange, onBlur } = form.register('email', { required: true })

    emailInput.addEventListener('change', onChange)
    emailInput.addEventListener('blur', onBlur)

    document.querySelector('form')!.addEventListener('submit', form.handleSubmit)
    // README:end
    const submit = () => {
      const event = new Event('submit', { cancelable: true })
      document.querySelector('form')!.dispatchEvent(event)
      return event
    }

    // `required: true`: an empty email is not submitted
    expect(submit().defaultPrevented).toBe(true)
    await flush()
    expect(form.getErrors()).toHaveProperty('email')
    expect(logins).toEqual([])

    emailInput.value = 'ada@example.com'
    emailInput.dispatchEvent(new Event('change'))
    emailInput.dispatchEvent(new Event('blur'))
    expect(form.getValues()).toEqual({ email: 'ada@example.com', password: '' })
    expect(form.isTouched('email')).toBe(true)

    submit()
    await flush()
    expect(logins).toEqual([{ email: 'ada@example.com', password: '' }])
  })
})

describe('README drift guard', () => {
  const readme = readFileSync(resolve(process.cwd(), 'README.md'), 'utf8')
  const blocks = [...readme.matchAll(/```(?:typescript|ts|tsx|js|javascript)\n([\s\S]*?)```/g)].map(
    (m) => m[1]!
  )
  /** `import ... from '...'` statements, also over several lines. */
  const IMPORT = /^import\b[^;]*?\bfrom '([^']+)'$/gm
  const normalize = (text: string) => text.replace(IMPORT, '').replace(/\s+/g, ' ').trim()

  it('every README example is reproduced verbatim in this file', () => {
    const source = readFileSync(resolve(process.cwd(), 'tests/readme/readme-examples.test.tsx'), 'utf8')
    const reproduced = [...source.matchAll(/\/\/ README:begin\n([\s\S]*?)\/\/ README:end/g)].map(
      (m) => normalize(m[1]!)
    )
    // Quick Start: React, Vanilla JS
    expect(blocks).toHaveLength(2)
    expect(blocks.map(normalize)).toEqual(reproduced)
  })

  it('every name a README block imports is exported by that entry point', async () => {
    const entries: Record<string, Record<string, unknown>> = {
      '@oxog/formkeeper': await import('@/index'),
      '@oxog/formkeeper/react': await import('@/adapters/react'),
    }
    const imports = blocks.flatMap((block) => [...block.matchAll(IMPORT)])
    expect(imports.map((m) => m[1])).toEqual(['@oxog/formkeeper/react', '@oxog/formkeeper'])
    let checked = 0
    for (const [statement, from] of imports) {
      const names = /\{([^}]*)\}/
        .exec(statement)![1]!
        .split(',')
        .map((name) => name.trim())
      for (const name of names) {
        expect(typeof entries[from!]![name], `${name} from ${from}`).toBe('function')
        checked++
      }
    }
    expect(checked).toBe(4)
  })
})
