import { motion } from 'framer-motion'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { CodeBlock } from '@/components/code/CodeBlock'

const frameworkExamples = {
  react: {
    label: 'React',
    code: `import { useForm, useField, FormProvider } from '@oxog/formkeeper/react'

function ContactForm() {
  const form = useForm({
    initialValues: { name: '', email: '', message: '' },
    onSubmit: async (values) => {
      await sendMessage(values)
    },
  })

  return (
    <FormProvider form={form}>
      <form onSubmit={(e) => { e.preventDefault(); form.handleSubmit() }}>
        <ContactFields />
        <button type="submit" disabled={form.formState.isSubmitting}>Send</button>
      </form>
    </FormProvider>
  )
}

// useField() reads the form from <FormProvider>, so fields live in a child
function ContactFields() {
  const name = useField('name', { required: 'Name is required' })
  const email = useField('email', {
    required: 'Email is required',
    pattern: { value: /^\\S+@\\S+$/, message: 'Invalid email' },
  })
  const message = useField('message', {
    minLength: { value: 10, message: 'Min 10 characters' },
  })

  return (
    <>
      <input {...name.register()} placeholder="Name" />
      {name.touched && name.error && <span>{name.error}</span>}
      <input {...email.register()} placeholder="Email" />
      {email.touched && email.error && <span>{email.error}</span>}
      <textarea {...message.register()} placeholder="Message" />
      {message.touched && message.error && <span>{message.error}</span>}
    </>
  )
}`,
  },
  vue: {
    label: 'Vue',
    code: `<script setup lang="ts">
import { useForm, useField } from '@oxog/formkeeper/vue'

const { handleSubmit, isSubmitting } = useForm({
  initialValues: { name: '', email: '', message: '' },
  onSubmit: async (values) => {
    await sendMessage(values)
  },
})

// useForm() makes the form available to useField() in this component
const { value: name, error: nameError, register: nameField } = useField('name', {
  required: 'Name is required',
})
const { value: email, error: emailError, register: emailField } = useField('email', {
  required: 'Email is required',
  pattern: { value: /^\\S+@\\S+$/, message: 'Invalid email' },
})
const { value: message, error: messageError, register: messageField } = useField('message', {
  minLength: { value: 10, message: 'Min 10 characters' },
})
</script>

<template>
  <form @submit="handleSubmit">
    <input :value="name" @input="nameField().onChange" @blur="nameField().onBlur" placeholder="Name" />
    <span v-if="nameError">{{ nameError }}</span>
    <input :value="email" @input="emailField().onChange" @blur="emailField().onBlur" placeholder="Email" />
    <span v-if="emailError">{{ emailError }}</span>
    <textarea :value="message" @input="messageField().onChange" @blur="messageField().onBlur" placeholder="Message" />
    <span v-if="messageError">{{ messageError }}</span>
    <button type="submit" :disabled="isSubmitting">Send</button>
  </form>
</template>`,
  },
  svelte: {
    label: 'Svelte',
    code: `<script lang="ts">
  import { createFormStore, fieldStore } from '@oxog/formkeeper/svelte'

  const form = createFormStore({
    initialValues: { name: '', email: '', message: '' },
    onSubmit: async (values) => {
      await sendMessage(values)
    },
  })

  // fieldStore() takes the underlying form instance
  const name = fieldStore(form.form, 'name', { required: 'Required' })
  const email = fieldStore(form.form, 'email', {
    required: 'Required',
    pattern: { value: /^\\S+@\\S+$/, message: 'Invalid' },
  })
  const message = fieldStore(form.form, 'message', {
    minLength: { value: 10, message: 'Min 10 chars' },
  })
</script>

<form on:submit|preventDefault={form.handleSubmit}>
  <input value={$name.value} on:input={name.register().onChange} on:blur={name.register().onBlur} placeholder="Name" />
  {#if $name.error}<span>{$name.error}</span>{/if}
  <input value={$email.value} on:input={email.register().onChange} on:blur={email.register().onBlur} placeholder="Email" />
  {#if $email.error}<span>{$email.error}</span>{/if}
  <textarea value={$message.value} on:input={message.register().onChange} on:blur={message.register().onBlur} placeholder="Message" />
  {#if $message.error}<span>{$message.error}</span>{/if}
  <button type="submit" disabled={$form.isSubmitting}>Send</button>
</form>`,
  },
  vanilla: {
    label: 'Vanilla JS',
    code: `import { createForm, type FieldRegistration } from '@oxog/formkeeper'

const form = createForm({
  initialValues: { name: '', email: '', message: '' },
  onSubmit: async (values) => {
    await sendMessage(values)
  },
})

// Wire a registered field to an <input>/<textarea> by id
function bind(id: string, field: FieldRegistration) {
  const el = document.getElementById(id) as HTMLInputElement
  el.addEventListener('input', field.onChange)
  el.addEventListener('blur', field.onBlur)
}

bind('name', form.register('name', { required: 'Name is required' }))
bind('email', form.register('email', {
  required: 'Email is required',
  pattern: { value: /^\\S+@\\S+$/, message: 'Invalid email' },
}))
bind('message', form.register('message', {
  minLength: { value: 10, message: 'Min 10 characters' },
}))

// Show errors whenever the form state changes
form.on('state-change', ({ state }) => console.log(state.errors))

// Handle form submission
document.querySelector('form')!.addEventListener('submit', form.handleSubmit)`,
  },
}

export function FrameworkShowcase() {
  return (
    <section className="py-16 md:py-24 bg-zinc-950/50">
      <div className="container">
        <motion.div
          className="text-center mb-12"
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
        >
          <h2 className="text-3xl md:text-4xl font-bold mb-4">
            Works with Your Stack
          </h2>
          <p className="text-muted-foreground max-w-2xl mx-auto">
            First-class support for React, Vue, Svelte, and vanilla JavaScript.
            Use the same core API across all frameworks.
          </p>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
        >
          <Tabs defaultValue="react" className="w-full">
            <TabsList className="grid w-full max-w-md mx-auto grid-cols-4 mb-8">
              {Object.entries(frameworkExamples).map(([key, value]) => (
                <TabsTrigger key={key} value={key}>
                  {value.label}
                </TabsTrigger>
              ))}
            </TabsList>
            {Object.entries(frameworkExamples).map(([key, value]) => (
              <TabsContent key={key} value={key}>
                <div className="max-w-4xl mx-auto">
                  <CodeBlock
                    code={value.code}
                    language={key === 'vue' ? 'html' : key === 'svelte' ? 'html' : 'tsx'}
                    filename={`ContactForm.${key === 'vue' ? 'vue' : key === 'svelte' ? 'svelte' : 'tsx'}`}
                    maxHeight="500px"
                  />
                </div>
              </TabsContent>
            ))}
          </Tabs>
        </motion.div>
      </div>
    </section>
  )
}
