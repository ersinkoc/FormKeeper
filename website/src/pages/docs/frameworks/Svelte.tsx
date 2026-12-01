import { Link } from 'react-router-dom'
import { ArrowRight } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { CodeBlock } from '@/components/code/CodeBlock'

export function SvelteFramework() {
  return (
    <div className="max-w-4xl">
      <h1 className="text-4xl font-bold mb-4">Svelte</h1>
      <p className="text-lg text-muted-foreground mb-8">
        FormKeeper provides Svelte stores (<code>createFormStore</code>, <code>fieldStore</code>,
        {' '}<code>formState</code>) that work with Svelte's <code>$store</code> syntax.
      </p>

      {/* Installation */}
      <section className="mb-12">
        <h2 className="text-2xl font-semibold mb-4">Installation</h2>
        <CodeBlock
          code="npm install @oxog/formkeeper"
          language="bash"
          showLineNumbers={false}
        />
      </section>

      {/* Stores */}
      <section className="mb-12">
        <h2 className="text-2xl font-semibold mb-4">Available APIs</h2>

        <h3 className="text-xl font-semibold mb-3 mt-6">createFormStore</h3>
        <p className="text-muted-foreground mb-4">
          Create a form store:
        </p>
        <CodeBlock
          code={`<script lang="ts">
  import { createFormStore } from '@oxog/formkeeper/svelte'

  interface LoginForm {
    email: string
    password: string
  }

  // A readable store of the form state, plus the form methods
  const form = createFormStore<LoginForm>({
    initialValues: {
      email: '',
      password: '',
    },
    onSubmit: async (values) => {
      await login(values)
    },
  })

  // $form: { values, errors, touched, dirty, isValid, isSubmitting, isSubmitSuccessful, submitCount }
  // form.form is the underlying form instance (for fieldStore, formState, plugins)
</script>

<form on:submit|preventDefault={form.handleSubmit}>
  <!-- fields -->
  <button type="submit" disabled={$form.isSubmitting}>Log in</button>
</form>`}
          language="svelte"
        />

        <h3 className="text-xl font-semibold mb-3 mt-8">fieldStore</h3>
        <p className="text-muted-foreground mb-4">
          Register and manage a single field:
        </p>
        <CodeBlock
          code={`<script lang="ts">
  import { createFormStore, fieldStore } from '@oxog/formkeeper/svelte'

  const form = createFormStore({
    initialValues: { email: '' },
    onSubmit: (values) => console.log(values),
  })

  // Registers the field; $email = { value, error, touched, dirty, validating }
  const email = fieldStore(form.form, 'email', {
    required: 'Email is required',
    pattern: {
      value: /^\\S+@\\S+$/,
      message: 'Invalid email',
    },
  })
  const { onChange, onBlur } = email.register()
</script>

<div>
  <input value={$email.value} on:input={onChange} on:blur={onBlur} type="email" />
  {#if $email.touched && $email.error}
    <span class="error">{$email.error}</span>
  {/if}
</div>`}
          language="svelte"
        />

        <h3 className="text-xl font-semibold mb-3 mt-8">Field arrays</h3>
        <p className="text-muted-foreground mb-4">
          Manage dynamic array fields:
        </p>
        <CodeBlock
          code={`<script lang="ts">
  import { createFormStore } from '@oxog/formkeeper/svelte'

  const form = createFormStore({
    initialValues: { items: [{ name: '' }] },
    onSubmit: (values) => console.log(values),
  })

  const items = form.useFieldArray('items')
  // items.fields always holds the current list: re-read it when the form changes
  $: fields = $form && items.fields
</script>

<div>
  {#each fields as field, index (field.id)}
    <div>
      <ItemField form={form.form} {index} />
      <button type="button" on:click={() => items.remove(index)}>Remove</button>
    </div>
  {/each}
  <button type="button" on:click={() => items.append({ name: '' })}>Add Item</button>
</div>`}
          language="svelte"
        />
      </section>

      {/* Complete Example */}
      <section className="mb-12">
        <h2 className="text-2xl font-semibold mb-4">Complete Example</h2>
        <CodeBlock
          code={`<!-- ContactForm.svelte -->
<script lang="ts">
  import { setContext } from 'svelte'
  import { createFormStore } from '@oxog/formkeeper/svelte'
  import NameField from './NameField.svelte'
  import SubmitButton from './SubmitButton.svelte'

  interface ContactForm {
    name: string
    email: string
    message: string
  }

  const form = createFormStore<ContactForm>({
    initialValues: {
      name: '',
      email: '',
      message: '',
    },
    onSubmit: async (values) => {
      await sendContactForm(values)
      form.reset()
    },
  })

  // Share the form instance with child components via Svelte's context
  setContext('form', form.form)
</script>

<form on:submit|preventDefault={form.handleSubmit} class="space-y-4">
  <NameField />
  <!-- EmailField, MessageField: same pattern as NameField -->
  <SubmitButton />
</form>

<!-- NameField.svelte -->
<script lang="ts">
  import { getContext } from 'svelte'
  import { fieldStore } from '@oxog/formkeeper/svelte'
  import type { Form } from '@oxog/formkeeper'

  const field = fieldStore(getContext<Form>('form'), 'name', {
    required: 'Name is required',
    minLength: { value: 2, message: 'Min 2 characters' },
  })
  const { onChange, onBlur } = field.register()
</script>

<div>
  <label>Name</label>
  <input value={$field.value} on:input={onChange} on:blur={onBlur} />
  {#if $field.touched && $field.error}
    <span class="error">{$field.error}</span>
  {/if}
</div>

<!-- SubmitButton.svelte -->
<script lang="ts">
  import { getContext } from 'svelte'
  import { formState } from '@oxog/formkeeper/svelte'
  import type { Form } from '@oxog/formkeeper'

  const state = formState(getContext<Form>('form'))
</script>

<button type="submit" disabled={$state.isSubmitting}>
  {$state.isSubmitting ? 'Sending...' : 'Send Message'}
</button>`}
          language="svelte"
          filename="ContactForm.svelte"
        />
      </section>

      {/* Binding Inputs */}
      <section className="mb-12">
        <h2 className="text-2xl font-semibold mb-4">Binding Inputs</h2>
        <p className="text-muted-foreground mb-4">
          Field stores are readable stores, so bind values one way and send changes
          through the field's handlers (<code>bind:value</code> needs a writable store):
        </p>

        <CodeBlock
          code={`<!-- field.register() returns { name, value, ref, onChange, onBlur, onFocus } -->
<script lang="ts">
  const name = fieldStore(form.form, 'name', { required: true })
  const { onChange, onBlur } = name.register()
</script>

<!-- onChange reads event.target (value, checked, valueAsNumber or files) -->
<input value={$name.value} on:input={onChange} on:blur={onBlur} />

<!-- Or set the value yourself -->
<input
  value={$name.value}
  on:input={(e) => name.setValue(e.currentTarget.value)}
  on:blur={() => name.setTouched()}
/>

<!-- Checkboxes: bind checked, onChange reads event.target.checked -->
<input type="checkbox" checked={$agree.value} on:change={agree.register().onChange} />`}
          language="svelte"
        />
      </section>

      {/* Next Steps */}
      <section>
        <h2 className="text-2xl font-semibold mb-4">Next Steps</h2>
        <div className="flex flex-wrap gap-4">
          <Button asChild>
            <Link to="/docs/frameworks/vue">
              Vue Guide
              <ArrowRight className="w-4 h-4 ml-2" />
            </Link>
          </Button>
          <Button variant="outline" asChild>
            <Link to="/examples">View Examples</Link>
          </Button>
        </div>
      </section>
    </div>
  )
}
