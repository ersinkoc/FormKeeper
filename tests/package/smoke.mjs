// Runs against the installed package (scripts/check-package.mjs).
import assert from 'node:assert/strict'

// devtools exposes itself on `window` (must not be renamed by the minifier)
globalThis.window = { addEventListener() {}, removeEventListener() {} }

const { createForm, Kernel } = await import('@oxog/formkeeper')
const { createAutosavePlugin, createDevToolsPlugin, createSchemaPlugin } =
  await import('@oxog/formkeeper/plugins')
const { useForm } = await import('@oxog/formkeeper/vue')
const { createFormStore } = await import('@oxog/formkeeper/svelte')
const react = await import('@oxog/formkeeper/react')
const { effectScope } = await import('vue')

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

// README vanilla example: register() handlers drive the form state
let submitted
const form = createForm({
  initialValues: { email: '', password: '' },
  onSubmit: (values) => {
    submitted = values
  },
})
const { onChange, onBlur } = form.register('email', { required: true })
onChange({ target: { type: 'email', value: 'a@b.c' } })
onBlur({})
assert.equal(form.getValues().email, 'a@b.c')
assert.equal(form.isTouched('email'), true)
await form.submit()
assert.deepEqual(submitted, { email: 'a@b.c', password: '' })

// prototype pollution
form.setValue('__proto__.polluted', 'yes')
form.setError('__proto__.polluted', 'yes')
assert.equal({}.polluted, undefined)

// plugins from options see the core plugins; schema errors block submit
let saved = 0
const withPlugins = createForm({
  initialValues: { a: '' },
  onSubmit: () => {
    throw new Error('must not submit')
  },
  plugins: [
    createAutosavePlugin({ onSave: () => saved++, debounceMs: 1 }),
    createSchemaPlugin({
      validator: {
        validate: (v) =>
          v.a ? { success: true } : { success: false, errors: { a: 'A required' } },
      },
    }),
    createDevToolsPlugin(),
  ],
})
withPlugins.setValue('a', '')
await sleep(10)
assert.equal(saved, 1)
await withPlugins.submit()
assert.equal(withPlugins.getError('a'), 'A required')
assert.equal(globalThis.window.__FORMKEEPER_DEVTOOLS__, withPlugins.getPlugin('devtools'))

// Entry points share one kernel implementation
const scope = effectScope()
const vueForm = scope.run(() => useForm({ initialValues: { a: '' }, onSubmit() {} }))
let kernel
vueForm.form.registerPlugin({
  name: 'probe',
  version: '1',
  type: 'optional',
  install(k) {
    kernel = k
  },
  uninstall() {},
})
assert.ok(kernel instanceof Kernel, 'vue entry uses the Kernel class of the main entry')
vueForm.setValue('a', 'x')
assert.equal(vueForm.values.value.a, 'x')
scope.stop()

const store = createFormStore({ initialValues: { a: 1 }, onSubmit() {} })
let last
const unsubscribe = store.subscribe((s) => (last = s))
store.setValue('a', 2)
assert.equal(last.values.a, 2)
unsubscribe()
store.destroy()

assert.equal(typeof react.useForm, 'function')
assert.equal(typeof react.Controller, 'function')
console.log('ESM smoke ok')
