/**
 * Regression tests for defects present in 1.3.3 (each one failed before the fix)
 */
import { z } from 'zod'
import { createForm } from '@/create-form'
import { createAutosavePlugin, createSchemaPlugin, zodAdapter } from '@/plugins'

describe('schema plugin with fields named like Object.prototype members', () => {
  const schema = z.object({
    constructor: z.string().min(1, 'Constructor required'),
    email: z.string().email('Invalid email'),
  })

  it('reports and clears their errors', async () => {
    const onSubmit = vi.fn()
    const form = createForm({
      initialValues: { constructor: '', email: 'bad' },
      onSubmit,
      plugins: [createSchemaPlugin({ validator: zodAdapter(schema) })],
    })
    await form.submit()
    expect(form.getError('constructor')).toBe('Constructor required')

    form.setValues({ constructor: 'Ferrari', email: 'ada@example.com' })
    await form.submit()
    expect(onSubmit).toHaveBeenCalledTimes(1)
    expect(form.getErrors()).toEqual({})
  })

  it('does not mark such a field invalid when another field has an error', async () => {
    const form = createForm({
      initialValues: { toString: 'fine', email: 'bad' },
      onSubmit: vi.fn(),
      plugins: [
        createSchemaPlugin({
          validator: zodAdapter(z.object({ toString: z.string(), email: z.string().email() })),
        }),
      ],
    })
    const api = form.getPlugin<{ validateField(name: string): Promise<boolean> }>('schema')!
    expect(await api.validateField('toString')).toBe(true)
    expect(form.getError('toString')).toBeUndefined()
  })
})

describe('autosave with a throwing shouldSave', () => {
  afterEach(() => vi.useRealTimers())

  it('reports the error through the form instead of an unhandled rejection', async () => {
    vi.useFakeTimers()
    const unhandled: unknown[] = []
    const probe = (reason: unknown) => unhandled.push(reason)
    process.on('unhandledRejection', probe)
    try {
      const onSave = vi.fn()
      const form = createForm({
        initialValues: { name: '' },
        onSubmit: vi.fn(),
        plugins: [
          createAutosavePlugin<{ name: string }>({
            debounceMs: 10,
            onSave,
            shouldSave: () => {
              throw new Error('shouldSave failed')
            },
          }),
        ],
      })
      const errors: string[] = []
      form.on('error', (event) => {
        if (event.type === 'error') errors.push(`${event.context}: ${event.error.message}`)
      })
      form.setValue('name', 'x')
      await vi.advanceTimersByTimeAsync(20)
      vi.useRealTimers()
      await new Promise((resolve) => setTimeout(resolve, 0))

      expect(errors).toEqual(['autosave: shouldSave failed'])
      expect(onSave).not.toHaveBeenCalled()
      expect(unhandled).toEqual([])
      form.destroy()
    } finally {
      process.off('unhandledRejection', probe)
    }
  })
})
