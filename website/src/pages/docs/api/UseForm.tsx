import { CodeBlock } from '@/components/code/CodeBlock'

export default function UseForm() {
  return (
    <div className="max-w-4xl">
      <h1 className="text-4xl font-bold mb-4">useForm</h1>
      <p className="text-lg text-muted-foreground mb-8">
        The primary React hook for creating and managing form state.
      </p>

      <section className="mb-12">
        <h2 className="text-2xl font-semibold mb-4">Import</h2>
        <CodeBlock code={`import { useForm } from '@oxog/formkeeper/react'`} language="typescript" />
      </section>

      <section className="mb-12">
        <h2 className="text-2xl font-semibold mb-4">Basic Usage</h2>
        <CodeBlock
          code={`function LoginForm() {
  const form = useForm({
    initialValues: {
      email: '',
      password: '',
    },
    onSubmit: async (values) => {
      await api.login(values)
    },
  })

  return (
    <form onSubmit={form.handleSubmit}>
      {/* form fields */}
    </form>
  )
}`}
          language="tsx"
          filename="LoginForm.tsx"
        />
      </section>

      <section className="mb-12">
        <h2 className="text-2xl font-semibold mb-4">Options</h2>
        <div className="overflow-x-auto mb-6">
          <table className="min-w-full border border-border rounded-lg">
            <thead className="bg-muted">
              <tr>
                <th className="px-4 py-2 text-left">Option</th>
                <th className="px-4 py-2 text-left">Type</th>
                <th className="px-4 py-2 text-left">Description</th>
              </tr>
            </thead>
            <tbody>
              <tr className="border-t border-border">
                <td className="px-4 py-2"><code>initialValues</code></td>
                <td className="px-4 py-2 text-muted-foreground">TValues</td>
                <td className="px-4 py-2 text-muted-foreground">Initial form values (required)</td>
              </tr>
              <tr className="border-t border-border">
                <td className="px-4 py-2"><code>onSubmit</code></td>
                <td className="px-4 py-2 text-muted-foreground">(values) =&gt; void</td>
                <td className="px-4 py-2 text-muted-foreground">Submit handler (required)</td>
              </tr>
              <tr className="border-t border-border">
                <td className="px-4 py-2"><code>validate</code></td>
                <td className="px-4 py-2 text-muted-foreground">(values) =&gt; errors</td>
                <td className="px-4 py-2 text-muted-foreground">Form-level validation</td>
              </tr>
              <tr className="border-t border-border">
                <td className="px-4 py-2"><code>mode</code></td>
                <td className="px-4 py-2 text-muted-foreground">ValidationMode</td>
                <td className="px-4 py-2 text-muted-foreground">When to validate (default: 'onSubmit')</td>
              </tr>
              <tr className="border-t border-border">
                <td className="px-4 py-2"><code>reValidateMode</code></td>
                <td className="px-4 py-2 text-muted-foreground">ValidationMode</td>
                <td className="px-4 py-2 text-muted-foreground">Mode used after the first submit (default: same as mode)</td>
              </tr>
              <tr className="border-t border-border">
                <td className="px-4 py-2"><code>onError</code></td>
                <td className="px-4 py-2 text-muted-foreground">(errors) =&gt; void</td>
                <td className="px-4 py-2 text-muted-foreground">Called when a submit fails validation</td>
              </tr>
              <tr className="border-t border-border">
                <td className="px-4 py-2"><code>shouldFocusError</code></td>
                <td className="px-4 py-2 text-muted-foreground">boolean</td>
                <td className="px-4 py-2 text-muted-foreground">Focus the first field with an error on submit (default: false)</td>
              </tr>
              <tr className="border-t border-border">
                <td className="px-4 py-2"><code>shouldUnregister</code></td>
                <td className="px-4 py-2 text-muted-foreground">boolean</td>
                <td className="px-4 py-2 text-muted-foreground">Unregister fields when their useField() component unmounts</td>
              </tr>
              <tr className="border-t border-border">
                <td className="px-4 py-2"><code>plugins</code></td>
                <td className="px-4 py-2 text-muted-foreground">Plugin[]</td>
                <td className="px-4 py-2 text-muted-foreground">Array of plugins to install</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <p className="text-muted-foreground mb-12">
        The form is created once, on the first render: later changes to <code>mode</code> or
        <code> plugins</code> are ignored, while <code>onSubmit</code>, <code>onError</code> and
        <code> validate</code> always call the latest version you passed. The form is destroyed
        when the component unmounts.
      </p>

      <section className="mb-12">
        <h2 className="text-2xl font-semibold mb-4">Return Value</h2>
        <p className="text-muted-foreground mb-4">
          Every method of a <code>createForm()</code> instance (see createForm), plus a
          reactive <code>formState</code>. Pass the returned object to <code>FormProvider</code> so
          child components can use <code>useField</code>, <code>useFieldArray</code> and <code>useWatch</code>.
        </p>
        <div className="overflow-x-auto mb-6">
          <table className="min-w-full border border-border rounded-lg">
            <thead className="bg-muted">
              <tr>
                <th className="px-4 py-2 text-left">Property</th>
                <th className="px-4 py-2 text-left">Type</th>
                <th className="px-4 py-2 text-left">Description</th>
              </tr>
            </thead>
            <tbody>
              <tr className="border-t border-border">
                <td className="px-4 py-2"><code>register</code></td>
                <td className="px-4 py-2 text-muted-foreground">(name, rules?) =&gt; FieldReg</td>
                <td className="px-4 py-2 text-muted-foreground">Register a field with optional rules</td>
              </tr>
              <tr className="border-t border-border">
                <td className="px-4 py-2"><code>setValue</code></td>
                <td className="px-4 py-2 text-muted-foreground">(name, value) =&gt; void</td>
                <td className="px-4 py-2 text-muted-foreground">Set a field value</td>
              </tr>
              <tr className="border-t border-border">
                <td className="px-4 py-2"><code>getValues</code></td>
                <td className="px-4 py-2 text-muted-foreground">(name?) =&gt; any</td>
                <td className="px-4 py-2 text-muted-foreground">Get all or specific value</td>
              </tr>
              <tr className="border-t border-border">
                <td className="px-4 py-2"><code>setError</code></td>
                <td className="px-4 py-2 text-muted-foreground">(name, error) =&gt; void</td>
                <td className="px-4 py-2 text-muted-foreground">Set a field error</td>
              </tr>
              <tr className="border-t border-border">
                <td className="px-4 py-2"><code>handleSubmit</code></td>
                <td className="px-4 py-2 text-muted-foreground">(e?: Event) =&gt; Promise</td>
                <td className="px-4 py-2 text-muted-foreground">Submit handler for <code>{'<form onSubmit={form.handleSubmit}>'}</code>: accepts a DOM <code>Event</code> or React <code>FormEvent</code> and calls <code>preventDefault()</code></td>
              </tr>
              <tr className="border-t border-border">
                <td className="px-4 py-2"><code>formState</code></td>
                <td className="px-4 py-2 text-muted-foreground">FormState</td>
                <td className="px-4 py-2 text-muted-foreground">values, errors, touched, dirty, isValid, isSubmitting, isSubmitSuccessful, submitCount (re-renders on change)</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section className="mb-12">
        <h2 className="text-2xl font-semibold mb-4">With Validation</h2>
        <CodeBlock
          code={`const form = useForm({
  initialValues: { email: '', password: '' },
  mode: 'onBlur',
  validate: (values) => {
    const errors: Record<string, string> = {}
    if (!values.email) errors.email = 'Required'
    if (values.password.length < 8) {
      errors.password = 'Minimum 8 characters'
    }
    return errors
  },
  onSubmit: async (values) => {
    await api.register(values)
  },
  onError: (errors) => {
    console.log('Validation failed:', errors)
  }
})`}
          language="tsx"
        />
      </section>

      <section className="mb-12">
        <h2 className="text-2xl font-semibold mb-4">With Plugins</h2>
        <CodeBlock
          code={`import { useForm } from '@oxog/formkeeper/react'
import { createWizardPlugin, createAutosavePlugin } from '@oxog/formkeeper/plugins'
import type { WizardAPI, AutosaveAPI } from '@oxog/formkeeper/plugins'

const form = useForm({
  initialValues: { name: '', email: '', address: '', phone: '' },
  plugins: [
    createWizardPlugin({
      steps: [
        { id: 'contact', title: 'Contact', fields: ['name', 'email'] },
        { id: 'address', title: 'Address', fields: ['address', 'phone'] }
      ]
    }),
    createAutosavePlugin({
      onSave: async (values) => saveDraft(values),
      debounceMs: 1000
    })
  ],
  onSubmit: async (values) => { /* ... */ }
})

// Access plugin APIs (getPlugin returns undefined for unknown names)
const wizard = form.getPlugin<WizardAPI>('wizard')!
await wizard.next() // validates the current step's fields first

const autosave = form.getPlugin<AutosaveAPI>('autosave')!
await autosave.save() // save now instead of waiting for the debounce`}
          language="tsx"
        />
      </section>

      <section className="mb-12">
        <h2 className="text-2xl font-semibold mb-4">TypeScript</h2>
        <CodeBlock
          code={`interface FormValues {
  email: string
  password: string
  remember: boolean
}

const form = useForm<FormValues>({
  initialValues: {
    email: '',
    password: '',
    remember: false
  },
  onSubmit: async (values) => {
    // values is typed as FormValues
    console.log(values.email) // string
  }
})`}
          language="tsx"
        />
      </section>
    </div>
  )
}
