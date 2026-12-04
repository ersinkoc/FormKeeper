/**
 * Regression tests for defects present in 1.3.4 (each one failed before the fix):
 * errors from user callbacks must reach the form's `error` event, never an
 * unhandled rejection.
 */
import { createForm } from '@/create-form'
import { createPersistPlugin } from '@/plugins'

const flush = () => new Promise((resolve) => setTimeout(resolve, 20))

function trackUnhandled() {
  const reasons: unknown[] = []
  const probe = (reason: unknown) => reasons.push(reason)
  process.on('unhandledRejection', probe)
  return { reasons, stop: () => process.off('unhandledRejection', probe) }
}

describe('errors from user callbacks', () => {
  it('reports sync and async event listener errors through the error event', async () => {
    const unhandled = trackUnhandled()
    try {
      const form = createForm({ initialValues: { a: '' }, onSubmit: () => {} })
      const reported: string[] = []
      const later = vi.fn()
      form.on('error', (event) => reported.push(`${event.context}:${event.error.message}`))
      form.on('change', () => {
        throw new Error('sync')
      })
      form.on('change', async () => {
        throw new Error('async')
      })
      form.on('change', later)
      form.setValue('a', 'x')
      await flush()

      expect(later).toHaveBeenCalledTimes(1)
      expect(reported.sort()).toEqual(['event:change:async', 'event:change:sync'])
      expect(unhandled.reasons).toEqual([])
    } finally {
      unhandled.stop()
    }
  })

  it('logs a throwing error handler with the package prefix instead of re-reporting it', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {})
    try {
      const form = createForm({ initialValues: { a: '' }, onSubmit: () => {} })
      const handler = vi.fn(() => {
        throw new Error('handler')
      })
      form.on('error', handler)
      form.on('change', () => {
        throw new Error('listener')
      })
      form.setValue('a', 'x')

      expect(handler).toHaveBeenCalledTimes(1)
      expect(spy).toHaveBeenCalledTimes(1)
      expect(spy.mock.calls[0]?.[0]).toBe('[FormKeeper] Error in event handler for error:')
    } finally {
      spy.mockRestore()
    }
  })

  it('reports async watch callbacks and plugin hooks', async () => {
    const unhandled = trackUnhandled()
    try {
      const form = createForm({
        initialValues: { a: '' },
        onSubmit: () => {},
        plugins: [
          {
            name: 'p',
            version: '1.0.0',
            type: 'optional',
            install() {},
            uninstall() {},
            hooks: {
              // eslint-disable-next-line @typescript-eslint/no-misused-promises -- async on purpose
              afterReset: async () => {
                throw new Error('hook')
              },
            },
          },
        ],
      })
      const reported: string[] = []
      form.on('error', (event) => reported.push(`${event.context}:${event.error.message}`))
      form.watch('a', async () => {
        throw new Error('watch')
      })
      form.setValue('a', 'x')
      form.reset()
      await flush()

      expect(reported).toContain('plugin:p:afterReset:hook')
      expect(reported).toContain('event:change:watch')
      expect(unhandled.reasons).toEqual([])
    } finally {
      unhandled.stop()
    }
  })

  it('reports a rejecting async onError option', async () => {
    const unhandled = trackUnhandled()
    try {
      const form = createForm({
        initialValues: { a: '' },
        onSubmit: () => {},
        // eslint-disable-next-line @typescript-eslint/no-misused-promises -- async on purpose
        onError: async () => {
          throw new Error('onError')
        },
      })
      const reported: string[] = []
      form.on('error', (event) => reported.push(`${event.context}:${event.error.message}`))
      form.register('a', { required: 'needed' })
      await form.submit()
      await flush()

      expect(reported).toEqual(['submit:onError'])
      expect(form.isSubmitting()).toBe(false)
      expect(unhandled.reasons).toEqual([])
    } finally {
      unhandled.stop()
    }
  })

  it('reports persist serializer failures through the error event', async () => {
    const form = createForm({
      initialValues: { a: '' },
      onSubmit: () => {},
      plugins: [
        createPersistPlugin({
          key: 'regression-1.3.5',
          debounceMs: 1,
          serialize: () => {
            throw new Error('serialize')
          },
        }),
      ],
    })
    const reported: string[] = []
    form.on('error', (event) => reported.push(`${event.context}:${event.error.message}`))
    form.setValue('a', 'x')
    await flush()
    form.destroy()

    expect(reported).toEqual(['persist:save:serialize'])
  })
})
