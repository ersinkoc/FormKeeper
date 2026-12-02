/**
 * Regression tests for bugs present in 1.2.0 (each one failed before the fix)
 */
import { createForm } from '@/create-form'

function deferred<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((r) => (resolve = r))
  return { promise, resolve }
}

/** Flush microtasks until `cond` holds (no timers involved) */
async function until(cond: () => boolean): Promise<void> {
  for (let i = 0; i < 200 && !cond(); i++) await Promise.resolve()
  expect(cond()).toBe(true)
}

describe('1.2.1 regressions', () => {
  describe('values edited while submit validation is pending', () => {
    function setup(initial: string) {
      const gates: Array<{ value: string; d: ReturnType<typeof deferred<string | true>> }> = []
      const onSubmit = vi.fn()
      const onError = vi.fn()
      const form = createForm<{ username: string }>({
        initialValues: { username: initial },
        mode: 'onChange',
        onSubmit,
        onError,
      })
      form.register('username', {
        validate: (value: string) => {
          // The first two runs are gated, later ones answer immediately
          if (gates.length >= 2) return value === 'taken' ? 'Username taken' : true
          const d = deferred<string | true>()
          gates.push({ value, d })
          return d.promise
        },
      })
      return { form, gates, onSubmit, onError }
    }

    it('never submits the old values on the strength of the newer value', async () => {
      const { form, gates, onSubmit } = setup('taken')
      const submitting = form.submit()
      await until(() => gates.length === 1)
      form.setValue('username', 'free')
      await until(() => gates.length === 2)
      gates[1]!.d.resolve(true)
      // The stale run finishes last
      gates[0]!.d.resolve('Username taken')
      await submitting

      // 1.2.0 called onSubmit({ username: 'taken' })
      expect(onSubmit).toHaveBeenCalledTimes(1)
      expect(onSubmit).toHaveBeenCalledWith({ username: 'free' })
      expect(form.isSubmitting()).toBe(false)
    })

    it('does not submit when the edited value is invalid', async () => {
      const { form, gates, onSubmit, onError } = setup('free')
      const submitting = form.submit()
      await until(() => gates.length === 1)
      form.setValue('username', 'taken')
      await until(() => gates.length === 2)
      gates[0]!.d.resolve(true)
      gates[1]!.d.resolve('Username taken')
      await submitting

      expect(onSubmit).not.toHaveBeenCalled()
      expect(onError).toHaveBeenCalledTimes(1)
      expect(form.getError('username')).toBe('Username taken')
    })

    it('fails closed when validation keeps changing the values', async () => {
      let n = 0
      const onSubmit = vi.fn()
      const form = createForm({ initialValues: { a: 'v0' }, onSubmit })
      form.register('a', {
        validate: () => {
          form.setValue('a', `v${++n}`)
          return true
        },
      })
      await form.submit()
      expect(onSubmit).not.toHaveBeenCalled()
      expect(form.isSubmitting()).toBe(false)
    })
  })

  describe('dirty state of objects and arrays', () => {
    it('keeps per-field dirty flags after setValue on an object and array operations', () => {
      const form = createForm<any>({
        initialValues: { user: { name: 'a', email: 'e' }, items: [{ name: 'x' }, { name: 'y' }] },
        onSubmit: vi.fn(),
      })
      form.setValue('user', { name: 'b', email: 'e' })
      form.setValue('items.1.name', 'changed')
      form.useFieldArray('items').append({ name: 'z' })

      // 1.2.0 stored `{ user: true, items: true }`, so every field read as clean
      expect(form.isDirty('user.name')).toBe(true)
      expect(form.isDirty('user.email')).toBe(false)
      expect(form.isDirty('items.0.name')).toBe(false)
      expect(form.isDirty('items.1.name')).toBe(true)
      expect(form.isDirty('items.2')).toBe(true)
      expect(form.getDirty()).toEqual({
        user: { name: true, email: false },
        items: [{ name: false }, { name: true }, { name: true }],
      })
    })

    it('treats removed items, emptied arrays and Dates correctly', () => {
      const form = createForm<any>({
        initialValues: { tags: ['x', 'y'], list: [], when: { at: new Date(0) } },
        onSubmit: vi.fn(),
      })
      form.setValue('when', { at: new Date(0) })
      expect(form.isDirty()).toBe(false)

      form.useFieldArray('tags').remove(1)
      expect(form.isDirty('tags')).toBe(true)
      form.useFieldArray('list').append({})
      expect(form.isDirty('list')).toBe(true)
      form.setValue('when', { at: new Date(1) })
      expect(form.isDirty('when.at')).toBe(true)
    })
  })
})
