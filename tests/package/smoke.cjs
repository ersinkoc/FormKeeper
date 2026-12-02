// Runs against the installed package (scripts/check-package.mjs).
const assert = require('node:assert/strict')
const { createForm, Kernel } = require('@oxog/formkeeper')
const { createWizardPlugin } = require('@oxog/formkeeper/plugins')
const { createFormStore } = require('@oxog/formkeeper/svelte')

const form = createForm({
  initialValues: { user: { name: '', email: 'e' }, items: [{ n: 'a' }, { n: 'b' }] },
  onSubmit() {},
  plugins: [createWizardPlugin({ steps: [{ id: 's', title: 'S', fields: [] }] })],
})
form.setValues({ user: { name: 'Ada' } })
assert.deepEqual(form.getValues().user, { name: 'Ada', email: 'e' })

const items = form.useFieldArray('items')
items.remove(0)
assert.equal(items.fields.length, 1)
form.reset()
assert.equal(items.fields.length, 2)
assert.ok(form.getPlugin('wizard'))

let kernel
const store = createFormStore({ initialValues: {}, onSubmit() {} })
store.form.registerPlugin({
  name: 'probe',
  version: '1',
  type: 'optional',
  install(k) {
    kernel = k
  },
  uninstall() {},
})
assert.ok(kernel instanceof Kernel, 'svelte entry uses the Kernel class of the main entry (CJS)')
store.destroy()
console.log('CJS smoke ok')
