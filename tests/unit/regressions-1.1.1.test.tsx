/**
 * Regression tests for bugs present in 1.1.0 (each one failed before the fix)
 */
import type { FormEvent as ReactFormEvent, ReactNode } from 'react'
import { render, act, fireEvent, screen, waitFor } from '@testing-library/react'
import { useForm } from '@/adapters/react/use-form'
import { FormProvider } from '@/adapters/react/context'
import { useField } from '@/adapters/react/use-field'
import { Controller } from '@/adapters/react/controller'
import { createForm, type Form } from '@/create-form'
import {
  createDevToolsPlugin,
  createWizardPlugin,
  type WizardAPI,
  type DevToolsAPI,
} from '@/plugins'

describe('1.1.1 regressions', () => {
  describe('handleSubmit accepts React FormEvent', () => {
    it('type-checks as a React onSubmit handler and prevents the default', async () => {
      const onSubmit = vi.fn()
      const form = createForm({ initialValues: { a: '' }, onSubmit })
      // Compile-time check (tsconfig.test.json is strict): 1.1.0 typed the
      // parameter as DOM Event, so this assignment failed to compile.
      // eslint-disable-next-line @typescript-eslint/no-misused-promises -- the assignment is what this test checks
      const handler: (e: ReactFormEvent<HTMLFormElement>) => void = form.handleSubmit
      const preventDefault = vi.fn()
      handler({
        preventDefault,
        stopPropagation: vi.fn(),
      } as unknown as ReactFormEvent<HTMLFormElement>)
      await waitFor(() => expect(onSubmit).toHaveBeenCalled())
      expect(preventDefault).toHaveBeenCalled()

      // Works without an event and with a partial one
      await form.handleSubmit()
      await form.handleSubmit({})
      expect(onSubmit).toHaveBeenCalledTimes(3)
    })

    it('works as <form onSubmit={form.handleSubmit}>', async () => {
      const onSubmit = vi.fn()
      function App() {
        const form = useForm({ initialValues: { name: 'x' }, onSubmit })
        return (
          <form
            // eslint-disable-next-line @typescript-eslint/no-misused-promises -- the documented usage this test checks
            onSubmit={form.handleSubmit}
            data-testid="f"
          >
            <button type="submit">go</button>
          </form>
        )
      }
      render(<App />)
      fireEvent.submit(screen.getByTestId('f'))
      await waitFor(() => expect(onSubmit).toHaveBeenCalledWith({ name: 'x' }))
    })
  })

  describe('wizard', () => {
    it('re-renders the useForm component when the step changes', async () => {
      let wizard!: WizardAPI
      function Wizard() {
        const form = useForm({
          initialValues: {},
          onSubmit: () => {},
          plugins: [
            createWizardPlugin({
              steps: [
                { id: 'a', title: 'A', fields: [] },
                { id: 'b', title: 'B', fields: [] },
              ],
            }),
          ],
        })
        wizard = form.getPlugin<WizardAPI>('wizard')!
        return <span data-testid="step">step {wizard.getCurrentStep()}</span>
      }
      render(<Wizard />)
      expect(screen.getByTestId('step').textContent).toBe('step 0')
      await act(async () => {
        await wizard.next()
      })
      expect(screen.getByTestId('step').textContent).toBe('step 1')
      act(() => wizard.back())
      expect(screen.getByTestId('step').textContent).toBe('step 0')
    })

    it('does not validate optional steps when leaving them', async () => {
      const form = createForm({
        initialValues: { phone: '', email: '' },
        onSubmit: () => {},
        plugins: [
          createWizardPlugin({
            steps: [
              { id: 'contact', title: 'Contact', fields: ['phone'], optional: true },
              { id: 'account', title: 'Account', fields: ['email'] },
              { id: 'done', title: 'Done', fields: [] },
            ],
          }),
        ],
      })
      form.register('phone', { required: true })
      form.register('email', { required: true })
      const wizard = form.getPlugin<WizardAPI>('wizard')!

      expect(await wizard.next()).toBe(true) // optional step, empty required field
      expect(form.getError('phone')).toBeUndefined()
      expect(await wizard.next()).toBe(false) // required step still validated
      expect(form.getError('email')).toBe('This field is required')
    })
  })

  describe('field defaultValue', () => {
    function withForm(form: Form<any>) {
      return function Wrapper({ children }: { children: ReactNode }) {
        return <FormProvider form={form}>{children}</FormProvider>
      }
    }

    it('useField(name, { defaultValue }) stores the default in the form values', async () => {
      const onSubmit = vi.fn()
      const form = createForm<Record<string, any>>({ initialValues: {}, onSubmit })
      function Field() {
        const field = useField('nickname', { defaultValue: 'anon' })
        return <span data-testid="v">{String(field.value)}</span>
      }
      const Wrapper = withForm(form)
      render(
        <Wrapper>
          <Field />
        </Wrapper>
      )
      expect(screen.getByTestId('v').textContent).toBe('anon')
      expect(form.getValues()).toEqual({ nickname: 'anon' })
      expect(form.isDirty('nickname')).toBe(false)

      await act(async () => {
        await form.submit()
      })
      expect(onSubmit).toHaveBeenCalledWith({ nickname: 'anon' })

      act(() => form.setValue('nickname', 'bob'))
      act(() => form.reset())
      expect(form.getValues()).toEqual({ nickname: 'anon' })
    })

    it('Controller defaultValue is submitted', async () => {
      const onSubmit = vi.fn()
      const form = createForm<Record<string, any>>({ initialValues: {}, onSubmit })
      const Wrapper = withForm(form)
      render(
        <Wrapper>
          <Controller
            name="color"
            defaultValue="red"
            render={({ field }) => <i data-testid="c">{field.value}</i>}
          />
        </Wrapper>
      )
      expect(screen.getByTestId('c').textContent).toBe('red')
      await act(async () => {
        await form.submit()
      })
      expect(onSubmit).toHaveBeenCalledWith({ color: 'red' })
    })

    it('does not override an existing value', () => {
      const form = createForm<Record<string, any>>({
        initialValues: { nickname: 'set' },
        onSubmit: () => {},
      })
      function Field() {
        useField('nickname', { defaultValue: 'anon' })
        return null
      }
      const Wrapper = withForm(form)
      render(
        <Wrapper>
          <Field />
        </Wrapper>
      )
      expect(form.getValues()).toEqual({ nickname: 'set' })
    })
  })

  describe('required', () => {
    it('treats an unchecked checkbox (false) as missing', async () => {
      const onSubmit = vi.fn()
      const form = createForm({ initialValues: { terms: false }, onSubmit })
      form.register('terms', { required: 'You must accept the terms' })
      await form.submit()
      expect(onSubmit).not.toHaveBeenCalled()
      expect(form.getError('terms')).toBe('You must accept the terms')

      form.setValue('terms', true)
      await form.submit()
      expect(onSubmit).toHaveBeenCalledWith({ terms: true })
    })

    it('still accepts 0 for a required number', async () => {
      const form = createForm({ initialValues: { qty: 0 }, onSubmit: () => {} })
      form.register('qty', { required: true })
      expect(await form.validate()).toBe(true)
    })
  })

  describe('devtools', () => {
    afterEach(() => {
      delete (window as any).__FORMKEEPER_DEVTOOLS__
    })

    it('does nothing when created with enabled: false', async () => {
      const form = createForm({
        initialValues: { a: 1 },
        onSubmit: () => {},
        plugins: [createDevToolsPlugin({ enabled: false })],
      })
      await form.submit()
      form.reset()
      const devtools = form.getPlugin<DevToolsAPI>('devtools')!
      expect((window as any).__FORMKEEPER_DEVTOOLS__).toBeUndefined()
      expect(devtools.getSnapshots()).toEqual([])
      expect(devtools.getLogs()).toEqual([])

      devtools.setEnabled(true)
      expect((window as any).__FORMKEEPER_DEVTOOLS__).toBe(devtools)
      await form.submit()
      expect(devtools.getSnapshots().length).toBeGreaterThan(0)

      devtools.setEnabled(false)
      expect((window as any).__FORMKEEPER_DEVTOOLS__).toBeUndefined()
      form.destroy()
    })
  })

  describe('cleared number input', () => {
    it('register() exposes NaN as an empty string', () => {
      const form = createForm({ initialValues: { age: 30 }, onSubmit: () => {} })
      const { onChange } = form.register('age')
      onChange({ target: { type: 'number', valueAsNumber: NaN, value: '' } })
      expect(Number.isNaN(form.getValues('age'))).toBe(true)
      expect(form.register('age').value).toBe('')
    })

    it('does not make React warn about value={NaN}', () => {
      const errors = vi.spyOn(console, 'error').mockImplementation(() => {})
      let form!: Form<{ age: number }>
      function N() {
        form = useForm({ initialValues: { age: 30 }, onSubmit: () => {} })
        return <input type="number" data-testid="age" {...form.register('age')} />
      }
      render(<N />)
      act(() => form.setValue('age', NaN))
      expect(errors.mock.calls.filter((args) => String(args[0]).includes('NaN'))).toEqual([])
      expect(screen.getByTestId<HTMLInputElement>('age').value).toBe('')
      errors.mockRestore()
    })
  })
})
