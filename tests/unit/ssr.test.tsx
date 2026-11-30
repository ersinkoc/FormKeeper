// @vitest-environment node
import { renderToString } from 'react-dom/server'
import { createForm } from '@/create-form'
import {
  createPersistPlugin,
  createDevToolsPlugin,
  createFocusManagerPlugin,
  createAutosavePlugin,
} from '@/plugins'
import { useForm, useField, FormProvider, useFormState } from '@/adapters/react'

describe('SSR (no window/document)', () => {
  it('plugins are safe without a browser and log nothing', () => {
    expect(typeof window).toBe('undefined')
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const form = createForm({
      initialValues: { a: '' },
      onSubmit: vi.fn(),
      plugins: [
        createPersistPlugin({ key: 'k' }),
        createDevToolsPlugin(),
        createFocusManagerPlugin({ focusOnMount: true }),
        createAutosavePlugin({ onSave: vi.fn() }),
      ],
    })
    // also install after creation (always sees the core plugins)
    form.registerPlugin({ ...createPersistPlugin({ key: 'k2' }), name: 'persist-2' })
    form.setValue('a', 'x')
    form.getPlugin<any>('persist').save()
    form.getPlugin<any>('persist-2').save()
    form.destroy()
    expect(spy).not.toHaveBeenCalled()
    spy.mockRestore()
  })

  it('React hooks render on the server', () => {
    function Field() {
      const { value } = useField('email', { required: true })
      const state = useFormState()
      return (
        <span>
          {value}|{String(state.isValid)}
        </span>
      )
    }
    function App() {
      const form = useForm({ initialValues: { email: 'a@b.c' }, onSubmit: () => {} })
      return (
        <FormProvider form={form}>
          <Field />
        </FormProvider>
      )
    }
    expect(renderToString(<App />)).toContain('a@b.c<!-- -->|<!-- -->true')
  })
})
