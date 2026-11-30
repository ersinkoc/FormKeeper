import * as core from '@/index'
import * as kernel from '@/kernel'
import * as plugins from '@/plugins'
import * as optional from '@/plugins/optional'
import * as react from '@/adapters/react'
import * as vue from '@/adapters/vue'
import * as svelte from '@/adapters/svelte'

describe('public entry points', () => {
  it('export the documented runtime API', () => {
    expect(Object.keys(core).sort()).toEqual(['EventBus', 'Kernel', 'PluginRegistry', 'createForm'])
    expect(Object.keys(kernel).sort()).toEqual(['EventBus', 'Kernel', 'PluginRegistry'])
    for (const key of Object.keys(optional)) {
      expect(plugins).toHaveProperty(key)
    }
    expect(Object.keys(plugins).sort()).toEqual([
      'AutosavePlugin',
      'DevToolsPlugin',
      'FocusManagerPlugin',
      'PersistPlugin',
      'SchemaPlugin',
      'WizardPlugin',
      'createAutosavePlugin',
      'createDevToolsPlugin',
      'createFocusManagerPlugin',
      'createPersistPlugin',
      'createSchemaPlugin',
      'createWizardPlugin',
      'joiAdapter',
      'yupAdapter',
      'zodAdapter',
    ])
    expect(Object.keys(react).sort()).toEqual([
      'Controller',
      'FormProvider',
      'useField',
      'useFieldArray',
      'useForm',
      'useFormContext',
      'useFormState',
      'useWatch',
    ])
    expect(Object.keys(vue).sort()).toEqual([
      'FORM_CONTEXT_KEY',
      'injectForm',
      'provideForm',
      'useField',
      'useFieldArray',
      'useForm',
      'useFormState',
      'useWatch',
    ])
    expect(Object.keys(svelte).sort()).toEqual(['createFormStore', 'fieldStore', 'formState'])
  })
})
