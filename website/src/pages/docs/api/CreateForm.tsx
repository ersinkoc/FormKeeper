import { CodeBlock } from '@/components/code/CodeBlock'

export function CreateFormApi() {
  return (
    <div className="max-w-4xl">
      <h1 className="text-4xl font-bold mb-4">createForm</h1>
      <p className="text-lg text-muted-foreground mb-8">
        The core factory function for creating form instances.
      </p>

      {/* Signature */}
      <section className="mb-12">
        <h2 className="text-2xl font-semibold mb-4">Signature</h2>
        <CodeBlock
          code={`declare function createForm<TValues extends FieldValues = FieldValues>(
  options: FormOptions<TValues>
): Form<TValues>`}
          language="typescript"
        />
      </section>

      {/* Options */}
      <section className="mb-12">
        <h2 className="text-2xl font-semibold mb-4">Options</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b">
                <th className="text-left py-3 px-4 font-semibold">Property</th>
                <th className="text-left py-3 px-4 font-semibold">Type</th>
                <th className="text-left py-3 px-4 font-semibold">Default</th>
                <th className="text-left py-3 px-4 font-semibold">Description</th>
              </tr>
            </thead>
            <tbody>
              <tr className="border-b">
                <td className="py-3 px-4 font-mono text-primary">initialValues</td>
                <td className="py-3 px-4 font-mono">T</td>
                <td className="py-3 px-4">Required</td>
                <td className="py-3 px-4 text-muted-foreground">Initial form values</td>
              </tr>
              <tr className="border-b">
                <td className="py-3 px-4 font-mono text-primary">onSubmit</td>
                <td className="py-3 px-4 font-mono">(values: T) =&gt; void | Promise</td>
                <td className="py-3 px-4">Required</td>
                <td className="py-3 px-4 text-muted-foreground">Submit handler</td>
              </tr>
              <tr className="border-b">
                <td className="py-3 px-4 font-mono text-primary">mode</td>
                <td className="py-3 px-4 font-mono">ValidationMode</td>
                <td className="py-3 px-4">'onSubmit'</td>
                <td className="py-3 px-4 text-muted-foreground">When to validate</td>
              </tr>
              <tr className="border-b">
                <td className="py-3 px-4 font-mono text-primary">reValidateMode</td>
                <td className="py-3 px-4 font-mono">ValidationMode</td>
                <td className="py-3 px-4">same as mode</td>
                <td className="py-3 px-4 text-muted-foreground">Mode used after the first submit</td>
              </tr>
              <tr className="border-b">
                <td className="py-3 px-4 font-mono text-primary">shouldFocusError</td>
                <td className="py-3 px-4 font-mono">boolean</td>
                <td className="py-3 px-4">false</td>
                <td className="py-3 px-4 text-muted-foreground">Focus first error on submit (needs the field's ref)</td>
              </tr>
              <tr className="border-b">
                <td className="py-3 px-4 font-mono text-primary">plugins</td>
                <td className="py-3 px-4 font-mono">Plugin[]</td>
                <td className="py-3 px-4">[]</td>
                <td className="py-3 px-4 text-muted-foreground">Plugins to install</td>
              </tr>
              <tr className="border-b">
                <td className="py-3 px-4 font-mono text-primary">onError</td>
                <td className="py-3 px-4 font-mono">(errors) =&gt; void</td>
                <td className="py-3 px-4">-</td>
                <td className="py-3 px-4 text-muted-foreground">Called with the errors when a submit fails validation</td>
              </tr>
              <tr className="border-b">
                <td className="py-3 px-4 font-mono text-primary">validate</td>
                <td className="py-3 px-4 font-mono">(values: T) =&gt; errors | Promise</td>
                <td className="py-3 px-4">-</td>
                <td className="py-3 px-4 text-muted-foreground">Form-level validator (nested or flat path errors)</td>
              </tr>
              <tr className="border-b">
                <td className="py-3 px-4 font-mono text-primary">shouldUnregister</td>
                <td className="py-3 px-4 font-mono">boolean</td>
                <td className="py-3 px-4">false</td>
                <td className="py-3 px-4 text-muted-foreground">Unregister useField() fields when their component unmounts</td>
              </tr>
              <tr className="border-b">
                <td className="py-3 px-4 font-mono text-primary">delayError</td>
                <td className="py-3 px-4 font-mono">number</td>
                <td className="py-3 px-4">-</td>
                <td className="py-3 px-4 text-muted-foreground">Deprecated: not implemented, has no effect</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      {/* Return Value */}
      <section className="mb-12">
        <h2 className="text-2xl font-semibold mb-4">Return Value</h2>
        <p className="text-muted-foreground mb-4">
          Returns a <code className="text-primary">Form</code> instance with the following methods:
        </p>

        <h3 className="text-xl font-semibold mb-3">Field Management</h3>
        <CodeBlock
          code={`// Register a field with validation rules
form.register(name: string, rules?: ValidationRules): FieldRegistration

// Unregister a field (keeps its value)
form.unregister(name: string): void

// Get/set values
form.getValues(): T                 // Get all values (a snapshot)
form.getValues(name: string): any   // Get one value, e.g. 'user.email' or 'items.0.name'
form.setValue(name: string, value: any, options?: SetValueOptions): void
form.setValues(values: DeepPartial<T>, options?: SetValueOptions): void // deep-merged

// SetValueOptions: { shouldValidate?, shouldDirty?, shouldTouch? }`}
          language="typescript"
          className="mb-6"
        />

        <h3 className="text-xl font-semibold mb-3">Validation &amp; State</h3>
        <CodeBlock
          code={`// Validate form/field
form.validate(): Promise<boolean>
form.validateField(name: string): Promise<boolean>

// Error management
form.getErrors(): FormErrors<T>
form.getError(name: string): string | undefined
form.setError(name: string, error: string): void
form.clearError(name: string): void
form.clearErrors(): void

// State checks
form.isValid(): boolean
form.isValidating(): boolean
form.isFieldValidating(name: string): boolean

// Touched & dirty
form.getTouched(): TouchedFields<T>
form.isTouched(name: string): boolean
form.setTouched(name: string, touched?: boolean): void
form.getDirty(): DirtyFields<T>
form.isDirty(name?: string): boolean // no name: is any field dirty?`}
          language="typescript"
          className="mb-6"
        />

        <h3 className="text-xl font-semibold mb-3">Submission</h3>
        <CodeBlock
          code={`// Submit form (validates first; calls onSubmit only when valid)
form.submit(): Promise<void>
form.handleSubmit(e?: { preventDefault?(): void }): Promise<void> // DOM Event or React FormEvent; calls e.preventDefault(), then submit()

// Submission state
form.isSubmitting(): boolean
form.isSubmitSuccessful(): boolean
form.getSubmitCount(): number`}
          language="typescript"
          className="mb-6"
        />

        <h3 className="text-xl font-semibold mb-3">Reset, Watch, Plugins &amp; Events</h3>
        <CodeBlock
          code={`// Reset form (clears errors and submit count unless keepErrors / keepSubmitCount)
form.reset(values?: DeepPartial<T>, options?: ResetOptions): void
form.resetField(name: string, options?: ResetOptions): void

// Watch for changes (returns an unsubscribe function)
form.watch(callback: (values: T, prevValues: T) => void): () => void
form.watch(name: string, callback: (value: any, prevValue: any) => void): () => void

// Focus & arrays
form.setFocus(name: string): void
form.useFieldArray(name: string): FieldArrayReturn

// Plugins, events & lifecycle
form.registerPlugin(plugin: Plugin<T>): void
form.unregisterPlugin(name: string): void
form.getPlugin<P>(name: string): P | undefined // the plugin's API
form.listPlugins(): PluginInfo[]
form.on(eventType: EventType, handler): () => void
form.off(eventType: EventType, handler): void
form.emit(event: FormEvent<T>): void
form.getOptions(): FormOptions<T>
form.destroy(): void`}
          language="typescript"
        />
      </section>

      {/* Example */}
      <section className="mb-12">
        <h2 className="text-2xl font-semibold mb-4">Example</h2>
        <CodeBlock
          code={`import { createForm } from '@oxog/formkeeper'

const form = createForm({
  initialValues: {
    email: '',
    password: '',
    rememberMe: false,
  },
  mode: 'onBlur',
  onSubmit: async (values) => {
    const response = await api.login(values)
    if (response.ok) {
      window.location.href = '/dashboard'
    }
  },
  onError: (errors) => {
    console.error('Validation failed:', errors)
  },
})

// Register fields
const emailReg = form.register('email', {
  required: 'Email is required',
  pattern: {
    value: /^\\S+@\\S+$/,
    message: 'Invalid email format',
  },
})

const passwordReg = form.register('password', {
  required: 'Password is required',
  minLength: {
    value: 8,
    message: 'Password must be at least 8 characters',
  },
})

// Bind to DOM (vanilla JS)
const emailInput = document.querySelector<HTMLInputElement>('#email')!
emailInput.addEventListener('input', emailReg.onChange)
emailInput.addEventListener('blur', emailReg.onBlur)

const passwordInput = document.querySelector<HTMLInputElement>('#password')!
passwordInput.addEventListener('input', passwordReg.onChange)
passwordInput.addEventListener('blur', passwordReg.onBlur)

document.querySelector('form')!.addEventListener('submit', form.handleSubmit)`}
          language="typescript"
          filename="example.ts"
        />
      </section>
    </div>
  )
}
