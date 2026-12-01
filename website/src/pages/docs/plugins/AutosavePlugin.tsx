import { Link } from 'react-router-dom'
import { ArrowRight } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { CodeBlock } from '@/components/code/CodeBlock'

export function AutosavePlugin() {
  return (
    <div className="max-w-4xl">
      <h1 className="text-4xl font-bold mb-4">Autosave Plugin</h1>
      <p className="text-lg text-muted-foreground mb-8">
        Automatically save form changes to your backend after a debounce delay.
        Changes made while a save is running trigger another save afterwards.
      </p>

      {/* Setup */}
      <section className="mb-12">
        <h2 className="text-2xl font-semibold mb-4">Setup</h2>
        <CodeBlock
          code={`import { useForm } from '@oxog/formkeeper/react'
import { AutosavePlugin } from '@oxog/formkeeper/plugins'

const form = useForm({
  initialValues: {
    title: '',
    content: '',
  },
  plugins: [
    AutosavePlugin({
      onSave: async (values) => {
        await api.saveDraft(values)
      },
      debounceMs: 2000,  // Wait 2s after last change
    }),
  ],
  onSubmit: (values) => api.publish(values),
})`}
          language="typescript"
          filename="autosave-setup.ts"
        />
      </section>

      {/* Configuration */}
      <section className="mb-12">
        <h2 className="text-2xl font-semibold mb-4">Configuration</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b">
                <th className="text-left py-3 px-4 font-semibold">Option</th>
                <th className="text-left py-3 px-4 font-semibold">Type</th>
                <th className="text-left py-3 px-4 font-semibold">Default</th>
                <th className="text-left py-3 px-4 font-semibold">Description</th>
              </tr>
            </thead>
            <tbody>
              <tr className="border-b">
                <td className="py-3 px-4 font-mono text-primary">onSave</td>
                <td className="py-3 px-4 font-mono">function</td>
                <td className="py-3 px-4">Required</td>
                <td className="py-3 px-4 text-muted-foreground">Save callback (values) =&gt; void | Promise</td>
              </tr>
              <tr className="border-b">
                <td className="py-3 px-4 font-mono text-primary">debounceMs</td>
                <td className="py-3 px-4 font-mono">number</td>
                <td className="py-3 px-4">1000</td>
                <td className="py-3 px-4 text-muted-foreground">Delay (ms) after the last change before saving</td>
              </tr>
              <tr className="border-b">
                <td className="py-3 px-4 font-mono text-primary">onlyWhenValid</td>
                <td className="py-3 px-4 font-mono">boolean</td>
                <td className="py-3 px-4">false</td>
                <td className="py-3 px-4 text-muted-foreground">Skip saves while the form has errors</td>
              </tr>
              <tr className="border-b">
                <td className="py-3 px-4 font-mono text-primary">shouldSave</td>
                <td className="py-3 px-4 font-mono">(values) =&gt; boolean</td>
                <td className="py-3 px-4">-</td>
                <td className="py-3 px-4 text-muted-foreground">Skip a save when it returns false</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      {/* API */}
      <section className="mb-12">
        <h2 className="text-2xl font-semibold mb-4">Autosave API</h2>
        <CodeBlock
          code={`import type { AutosaveAPI } from '@oxog/formkeeper/plugins'

const autosave = form.getPlugin<AutosaveAPI>('autosave')!

// Manual trigger (cancels the pending debounced save)
await autosave.save()

// Turn autosave off/on
autosave.disable()
autosave.enable()

// Check state
autosave.isSaving()         // Currently saving?
autosave.isEnabled()        // Enabled?
autosave.getLastSaveTime()  // Timestamp (ms) of the last successful save, or null

// Save progress is reported as 'autosave' events
form.on('autosave', (event) => {
  console.log(event.status, event.error) // 'start' | 'success' | 'error'
})`}
          language="typescript"
        />
      </section>

      {/* Complete Example */}
      <section className="mb-12">
        <h2 className="text-2xl font-semibold mb-4">Complete Example</h2>
        <CodeBlock
          code={`import { useEffect, useState } from 'react'
import { useForm, useField, FormProvider } from '@oxog/formkeeper/react'
import { AutosavePlugin } from '@oxog/formkeeper/plugins'

type SaveStatus = 'idle' | 'saving' | 'saved' | 'error'

export function DocumentEditor() {
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('idle')

  const form = useForm({
    initialValues: {
      title: '',
      content: '',
    },
    plugins: [
      AutosavePlugin({
        debounceMs: 2000,
        onSave: async (values) => {
          await api.saveDraft(values)
        },
      }),
    ],
    onSubmit: async (values) => {
      await api.publish(values)
    },
  })

  // Follow the save progress
  useEffect(
    () =>
      form.on('autosave', (event) => {
        if (event.status === 'start') setSaveStatus('saving')
        if (event.status === 'success') setSaveStatus('saved')
        if (event.status === 'error') {
          setSaveStatus('error')
          console.error('Autosave failed:', event.error)
        }
      }),
    [form]
  )

  return (
    <FormProvider form={form}>
      <form onSubmit={(e) => { e.preventDefault(); form.handleSubmit() }}>
        <div className="flex items-center justify-between mb-4">
          <h1>Edit Document</h1>
          <SaveIndicator status={saveStatus} />
        </div>
        <TitleField />
        <ContentField />
        <button type="submit">
          Publish
        </button>
      </form>
    </FormProvider>
  )
}

function SaveIndicator({ status }: { status: SaveStatus }) {
  return (
    <span className="text-sm text-muted">
      {status === 'saving' && 'Saving...'}
      {status === 'saved' && 'All changes saved'}
      {status === 'error' && 'Save failed'}
    </span>
  )
}

function TitleField() {
  const { register } = useField('title')
  return <input {...register()} placeholder="Document title" />
}

function ContentField() {
  const { register } = useField('content')
  return <textarea {...register()} rows={20} placeholder="Start writing..." />
}`}
          language="tsx"
          filename="DocumentEditor.tsx"
        />
      </section>

      {/* Next Steps */}
      <section>
        <h2 className="text-2xl font-semibold mb-4">Next Steps</h2>
        <div className="flex flex-wrap gap-4">
          <Button asChild>
            <Link to="/docs/plugins/persist">
              Persist Plugin
              <ArrowRight className="w-4 h-4 ml-2" />
            </Link>
          </Button>
          <Button variant="outline" asChild>
            <Link to="/docs/plugins">All Plugins</Link>
          </Button>
        </div>
      </section>
    </div>
  )
}
