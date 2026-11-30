import { createForm, type Plugin } from '@/index'

// Plain interfaces (no index signature) must be accepted as form values
interface LoginValues {
  email: string
  remember: boolean
  address: { city: string }
}

describe('type surface', () => {
  it('accepts interfaces, optional handler args and typed plugins', async () => {
    const form = createForm<LoginValues>({
      initialValues: { email: '', remember: false, address: { city: '' } },
      validate: (values) => (values.email ? undefined : { email: 'Required' }),
      onSubmit: (values: LoginValues) => {
        void values.address.city
      },
    })
    const field = form.register('email')
    field.onBlur()
    field.onFocus()
    form.setValues({ address: { city: 'Paris' } })

    const plugin: Plugin<LoginValues> = {
      name: 'typed',
      version: '1.0.0',
      type: 'optional',
      install() {},
      uninstall() {},
      hooks: {
        beforeSubmit: (values) => ({ ...values, email: values.email.trim() }),
      },
    }
    form.registerPlugin(plugin)
    form.on('state-change', (event) => {
      void event.state.isValid
    })
    form.on('step-change', (event) => {
      void (event.from + event.to)
    })
    expect(await form.validate()).toBe(false)
    expect(form.getValues().address.city).toBe('Paris')
  })
})
