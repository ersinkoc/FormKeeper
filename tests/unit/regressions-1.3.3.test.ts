/**
 * Regression tests for defects present in 1.3.2 (each one failed before the fix)
 */
import { createForm } from '@/create-form'
import { createAutosavePlugin, type AutosaveAPI } from '@/plugins'

function deferred() {
  let resolve!: () => void
  const promise = new Promise<void>((r) => (resolve = r))
  return { promise, resolve }
}

/** Let pending microtasks run (no timers involved) */
async function flush(): Promise<void> {
  for (let i = 0; i < 20; i++) await Promise.resolve()
}

describe('autosave save() while a save is in flight', () => {
  it('waits for the running save and then saves the current values', async () => {
    const saved: string[] = []
    const gates: Array<ReturnType<typeof deferred>> = []
    const form = createForm({ initialValues: { a: 'v1' }, onSubmit: vi.fn() })
    form.registerPlugin(
      createAutosavePlugin<{ a: string }>({
        debounceMs: 60_000,
        onSave: (values) => {
          const gate = deferred()
          gates.push(gate)
          return gate.promise.then(() => {
            saved.push(values.a)
          })
        },
      })
    )
    const autosave = form.getPlugin<AutosaveAPI>('autosave')!

    const first = autosave.save()
    await flush()
    form.setValue('a', 'v2')
    let secondDone = false
    const second = autosave.save().then(() => (secondDone = true))
    await flush()
    expect(secondDone).toBe(false)

    gates[0]!.resolve()
    await first
    await flush()
    gates[1]!.resolve()
    await second
    form.destroy()

    expect(saved).toEqual(['v1', 'v2'])
  })
})
