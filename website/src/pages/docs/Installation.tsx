import { Link } from 'react-router-dom'
import { ArrowRight } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { CodeBlock } from '@/components/code/CodeBlock'
import { PackageManagerTabs } from '@/components/code/PackageManagerTabs'

export function Installation() {
  return (
    <div className="max-w-4xl">
      <h1 className="text-4xl font-bold mb-4">Installation</h1>
      <p className="text-lg text-muted-foreground mb-8">
        Get started with FormKeeper in your project.
      </p>

      {/* Package Installation */}
      <section className="mb-12">
        <h2 className="text-2xl font-semibold mb-4">Install the Package</h2>
        <p className="text-muted-foreground mb-4">
          Install FormKeeper using your preferred package manager:
        </p>
        <PackageManagerTabs />
      </section>

      {/* Framework Setup */}
      <section className="mb-12">
        <h2 className="text-2xl font-semibold mb-4">Framework Setup</h2>
        <p className="text-muted-foreground mb-6">
          FormKeeper provides first-class adapters for React, Vue, and Svelte.
          Choose your framework:
        </p>

        <div className="space-y-6">
          <div>
            <h3 className="text-xl font-semibold mb-3">React</h3>
            <CodeBlock
              code={`import { useForm, useField, FormProvider } from '@oxog/formkeeper/react'

function App() {
  const form = useForm({
    initialValues: { name: '' },
    onSubmit: (values) => console.log(values),
  })

  return (
    <FormProvider form={form}>
      <YourForm />
    </FormProvider>
  )
}`}
              language="tsx"
              filename="App.tsx"
            />
          </div>

          <div>
            <h3 className="text-xl font-semibold mb-3">Vue</h3>
            <CodeBlock
              code={`<script setup lang="ts">
import { useForm } from '@oxog/formkeeper/vue'

// useForm() also provides the form to useField()/useFieldArray()
// in this component and its children
const form = useForm({
  initialValues: { name: '' },
  onSubmit: (values) => console.log(values),
})
</script>

<template>
  <form @submit="form.handleSubmit">
    <YourFields />
  </form>
</template>`}
              language="html"
              filename="App.vue"
            />
          </div>

          <div>
            <h3 className="text-xl font-semibold mb-3">Svelte</h3>
            <CodeBlock
              code={`<script lang="ts">
  import { createFormStore, fieldStore } from '@oxog/formkeeper/svelte'

  const form = createFormStore({
    initialValues: { name: '' },
    onSubmit: (values) => console.log(values),
  })

  const name = fieldStore(form.form, 'name', { required: 'Name is required' })
</script>

<form on:submit|preventDefault={form.handleSubmit}>
  <input value={$name.value} on:input={name.register().onChange} on:blur={name.register().onBlur} />
  {#if $name.error}<span>{$name.error}</span>{/if}
</form>`}
              language="html"
              filename="App.svelte"
            />
          </div>

          <div>
            <h3 className="text-xl font-semibold mb-3">Vanilla JavaScript</h3>
            <CodeBlock
              code={`import { createForm } from '@oxog/formkeeper'

const form = createForm({
  initialValues: { name: '' },
  onSubmit: (values) => console.log(values),
})

// Register fields
const nameReg = form.register('name', { required: true })

// Bind to DOM
const nameInput = document.querySelector<HTMLInputElement>('#name')!
nameInput.addEventListener('input', nameReg.onChange)
nameInput.addEventListener('blur', nameReg.onBlur)

// Handle submit
document.querySelector('form')!.addEventListener('submit', form.handleSubmit)`}
              language="typescript"
              filename="main.ts"
            />
          </div>
        </div>
      </section>

      {/* TypeScript */}
      <section className="mb-12">
        <h2 className="text-2xl font-semibold mb-4">TypeScript Support</h2>
        <p className="text-muted-foreground mb-4">
          FormKeeper is written in TypeScript. Form values are typed from your type argument (or inferred from <code>initialValues</code>); field paths are plain strings:
        </p>
        <CodeBlock
          code={`interface FormValues {
  email: string
  password: string
  rememberMe: boolean
}

const form = useForm<FormValues>({
  initialValues: {
    email: '',
    password: '',
    rememberMe: false,
  },
  onSubmit: (values) => {
    // values is typed as FormValues
    console.log(values.email) // string
  },
})`}
          language="typescript"
          filename="types-example.ts"
        />
      </section>

      {/* Next Steps */}
      <section>
        <h2 className="text-2xl font-semibold mb-4">Next Steps</h2>
        <p className="text-muted-foreground mb-4">
          Now that you have FormKeeper installed, learn more about:
        </p>
        <div className="flex flex-wrap gap-4">
          <Button asChild>
            <Link to="/docs/quick-start">
              Quick Start
              <ArrowRight className="w-4 h-4 ml-2" />
            </Link>
          </Button>
          <Button variant="outline" asChild>
            <Link to="/docs/concepts/form-creation">Core Concepts</Link>
          </Button>
          <Button variant="outline" asChild>
            <Link to="/examples">View Examples</Link>
          </Button>
        </div>
      </section>
    </div>
  )
}
