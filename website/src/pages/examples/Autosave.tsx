import { Link } from 'react-router-dom'
import { ArrowLeft, ExternalLink } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { CodeBlock } from '@/components/code/CodeBlock'
import { BrowserWindow } from '@/components/code/BrowserWindow'
import { LiveAutosave } from '@/components/examples'

const autosaveCode = `import { useEffect, useState } from 'react'
import { useForm, useField, FormProvider } from '@oxog/formkeeper/react'
import {
  createAutosavePlugin,
  createPersistPlugin,
  type PersistAPI,
} from '@oxog/formkeeper/plugins'
import { Save, Clock } from 'lucide-react'

interface DraftValues {
  title: string
  content: string
  tags: string
}

// Your API call
async function saveDraft(values: DraftValues) {
  await fetch('/api/drafts/current', { method: 'PUT', body: JSON.stringify(values) })
}

export function AutosaveForm() {
  const [isSaving, setIsSaving] = useState(false)
  const [lastSaved, setLastSaved] = useState<Date | null>(null)

  const form = useForm<DraftValues>({
    initialValues: {
      title: '',
      content: '',
      tags: '',
    },
    plugins: [
      // Keep a local copy in localStorage and restore it on page load
      createPersistPlugin({ key: 'draft-post' }),
      // Save to the server 1 second after the last change
      createAutosavePlugin({
        debounceMs: 1000,
        onSave: saveDraft,
      }),
    ],
    onSubmit: async (values) => {
      console.log('Published:', values)
      // Clear the local draft after a successful submit
      discardDraft()
      alert('Post published!')
    },
  })

  // Autosave progress is reported as 'autosave' events
  useEffect(
    () =>
      form.on('autosave', (event) => {
        setIsSaving(event.status === 'start')
        if (event.status === 'success') setLastSaved(new Date())
      }),
    [form]
  )

  function discardDraft() {
    form.getPlugin<PersistAPI>('persist')?.clear()
    form.reset()
  }

  return (
    <FormProvider form={form}>
      <form onSubmit={(e) => { e.preventDefault(); form.handleSubmit() }} className="max-w-2xl mx-auto p-6">
        <div className="flex justify-between items-center mb-6">
          <h2 className="text-2xl font-bold">Write Post</h2>
          <div className="flex items-center gap-2 text-sm text-gray-500">
            {isSaving && (
              <>
                <Save className="w-4 h-4 animate-pulse" />
                Saving...
              </>
            )}
            {!isSaving && lastSaved && (
              <>
                <Clock className="w-4 h-4" />
                Saved {lastSaved.toLocaleTimeString()}
              </>
            )}
          </div>
        </div>

        <TitleField />
        <ContentField />
        <TagsField />

        <div className="flex gap-4 mt-6">
          <button
            type="button"
            onClick={discardDraft}
            className="px-4 py-2 border rounded-md"
          >
            Discard Draft
          </button>
          <button type="submit" className="px-4 py-2 bg-blue-600 text-white rounded-md">
            Publish
          </button>
        </div>
      </form>
    </FormProvider>
  )
}

function TitleField() {
  const { register, error } = useField('title', { required: 'Title required' })
  return (
    <div className="mb-4">
      <input
        {...register()}
        placeholder="Post title..."
        className="w-full px-4 py-3 text-2xl border-b focus:outline-none"
      />
      {error && <p className="text-sm text-red-500 mt-1">{error}</p>}
    </div>
  )
}

function ContentField() {
  const { register, error } = useField('content', { required: 'Content required' })
  return (
    <div className="mb-4">
      <textarea
        {...register()}
        placeholder="Write your post..."
        rows={10}
        className="w-full px-4 py-3 border rounded-md resize-none"
      />
      {error && <p className="text-sm text-red-500">{error}</p>}
    </div>
  )
}

function TagsField() {
  const { register } = useField('tags')
  return (
    <div>
      <input
        {...register()}
        placeholder="Tags (comma separated)"
        className="w-full px-4 py-2 border rounded-md"
      />
    </div>
  )
}`

export function AutosaveExample() {
  return (
    <div className="container py-12 max-w-5xl">
      <div className="mb-8">
        <Button variant="ghost" asChild className="mb-4">
          <Link to="/examples">
            <ArrowLeft className="w-4 h-4 mr-2" />
            Back to Examples
          </Link>
        </Button>

        <h1 className="text-4xl font-bold mb-4">Auto-save Draft</h1>
        <p className="text-lg text-muted-foreground">
          Save drafts to your server with the Autosave plugin and keep a local copy with the Persist plugin, restored on page reload.
        </p>
      </div>

      <section className="mb-12">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-2xl font-semibold">Live Preview</h2>
          <span className="text-xs bg-green-500/20 text-green-400 px-2 py-1 rounded-full">Interactive</span>
        </div>
        <BrowserWindow url="localhost:3000/write">
          <div className="bg-zinc-900">
            <LiveAutosave />
          </div>
        </BrowserWindow>
      </section>

      <section className="mb-12">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-2xl font-semibold">Source Code</h2>
          <Button variant="outline" size="sm" asChild>
            <Link to="/playground"><ExternalLink className="w-4 h-4 mr-2" />Open in Playground</Link>
          </Button>
        </div>
        <CodeBlock code={autosaveCode} language="tsx" filename="AutosaveForm.tsx" />
      </section>

      <section>
        <h2 className="text-2xl font-semibold mb-4">Key Concepts</h2>
        <ul className="space-y-3">
          <li className="flex gap-3">
            <div className="w-2 h-2 rounded-full bg-primary mt-2" />
            <div><strong>Autosave plugin</strong> - Calls your onSave 1 second (debounceMs) after the last change</div>
          </li>
          <li className="flex gap-3">
            <div className="w-2 h-2 rounded-full bg-primary mt-2" />
            <div><strong>Persist plugin</strong> - Stores the values in localStorage and restores them when the form is created</div>
          </li>
          <li className="flex gap-3">
            <div className="w-2 h-2 rounded-full bg-primary mt-2" />
            <div><strong>autosave events</strong> - start / success / error, for a save indicator</div>
          </li>
        </ul>
      </section>
    </div>
  )
}
