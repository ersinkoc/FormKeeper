/**
 * Regression (1.1.2): the Svelte adapter imported `readable` from
 * `svelte/store` at runtime. Svelte's builds are ESM-only, so
 * `require('@oxog/formkeeper/svelte')` failed with ERR_REQUIRE_ESM on Node
 * versions without `require(esm)` (Node 18, Node 20 before 20.19). The stores
 * now follow the Svelte store contract without importing `svelte`.
 */
import { get } from 'svelte/store'
import type * as SvelteStore from 'svelte/store'

vi.mock('svelte/store', async (original) => {
  const actual = await original<typeof SvelteStore>()
  return {
    ...actual,
    readable: () => {
      throw new Error('the adapter must not call svelte/store at runtime')
    },
  }
})

describe('Svelte adapter without a runtime svelte import', () => {
  it('creates working stores', async () => {
    const { createFormStore, fieldStore, formState } = await import('@/adapters/svelte')
    const { createForm } = await import('@/create-form')
    const store = createFormStore({ initialValues: { email: '' }, onSubmit: vi.fn() })
    store.setValue('email', 'a')
    expect(get(store).values).toEqual({ email: 'a' })

    const form = createForm({ initialValues: { name: 'x' }, onSubmit: vi.fn() })
    expect(get(fieldStore(form, 'name')).value).toBe('x')
    expect(get(formState(form)).values).toEqual({ name: 'x' })
  })

  it('counts each subscribe() call, starts on the first and stops after the last', async () => {
    const { formState } = await import('@/adapters/svelte')
    const { createForm } = await import('@/create-form')
    const form = createForm({ initialValues: { name: 'x' }, onSubmit: vi.fn() })
    const on = vi.spyOn(form, 'on')
    const state = formState(form)

    const run = vi.fn()
    const unsubscribeA = state.subscribe(run)
    const unsubscribeB = state.subscribe(run)
    expect(on).toHaveBeenCalledTimes(1)
    expect(run).toHaveBeenCalledTimes(2)

    run.mockClear()
    form.setValue('name', 'y')
    expect(run).toHaveBeenCalledTimes(2)

    unsubscribeA()
    run.mockClear()
    form.setValue('name', 'z')
    expect(run).toHaveBeenCalledTimes(1)

    unsubscribeB()
    run.mockClear()
    form.setValue('name', 'w')
    expect(run).not.toHaveBeenCalled()

    state.subscribe(run)()
    expect(on).toHaveBeenCalledTimes(2)
  })
})
