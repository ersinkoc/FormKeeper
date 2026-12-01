import { Link } from 'react-router-dom'
import { ArrowRight } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { CodeBlock } from '@/components/code/CodeBlock'

export function PersistPlugin() {
  return (
    <div className="max-w-4xl">
      <h1 className="text-4xl font-bold mb-4">Persist Plugin</h1>
      <p className="text-lg text-muted-foreground mb-8">
        Save form values to localStorage or sessionStorage and restore them when the
        form is created again (e.g. after a page reload). Without Web Storage (SSR,
        blocked storage) the plugin does nothing.
      </p>

      {/* Setup */}
      <section className="mb-12">
        <h2 className="text-2xl font-semibold mb-4">Setup</h2>
        <CodeBlock
          code={`import { useForm } from '@oxog/formkeeper/react'
import { PersistPlugin, type PersistAPI } from '@oxog/formkeeper/plugins'

const form = useForm({
  initialValues: {
    name: '',
    email: '',
    message: '',
  },
  plugins: [
    PersistPlugin({
      key: 'contact-form',  // Storage key
    }),
  ],
  onSubmit: async (values) => {
    await sendMessage(values)
    // Persisted data is not removed automatically: clear it after a successful submit
    form.getPlugin<PersistAPI>('persist')?.clear()
  },
})`}
          language="typescript"
          filename="persist-setup.ts"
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
                <td className="py-3 px-4 font-mono text-primary">key</td>
                <td className="py-3 px-4 font-mono">string</td>
                <td className="py-3 px-4">Required</td>
                <td className="py-3 px-4 text-muted-foreground">Storage key</td>
              </tr>
              <tr className="border-b">
                <td className="py-3 px-4 font-mono text-primary">storage</td>
                <td className="py-3 px-4 font-mono">'local' | 'session'</td>
                <td className="py-3 px-4">'local'</td>
                <td className="py-3 px-4 text-muted-foreground">localStorage or sessionStorage</td>
              </tr>
              <tr className="border-b">
                <td className="py-3 px-4 font-mono text-primary">debounceMs</td>
                <td className="py-3 px-4 font-mono">number</td>
                <td className="py-3 px-4">300</td>
                <td className="py-3 px-4 text-muted-foreground">Delay (ms) between a change and the save</td>
              </tr>
              <tr className="border-b">
                <td className="py-3 px-4 font-mono text-primary">include</td>
                <td className="py-3 px-4 font-mono">string[]</td>
                <td className="py-3 px-4">All fields</td>
                <td className="py-3 px-4 text-muted-foreground">Top-level keys to persist</td>
              </tr>
              <tr className="border-b">
                <td className="py-3 px-4 font-mono text-primary">exclude</td>
                <td className="py-3 px-4 font-mono">string[]</td>
                <td className="py-3 px-4">[]</td>
                <td className="py-3 px-4 text-muted-foreground">Top-level keys to skip</td>
              </tr>
              <tr className="border-b">
                <td className="py-3 px-4 font-mono text-primary">merge</td>
                <td className="py-3 px-4 font-mono">'merge' | 'replace'</td>
                <td className="py-3 px-4">'merge'</td>
                <td className="py-3 px-4 text-muted-foreground">Deep-merge stored values into the current ones, or replace each stored top-level value</td>
              </tr>
              <tr className="border-b">
                <td className="py-3 px-4 font-mono text-primary">serialize / deserialize</td>
                <td className="py-3 px-4 font-mono">functions</td>
                <td className="py-3 px-4">JSON</td>
                <td className="py-3 px-4 text-muted-foreground">Custom (de)serialization of the stored string</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      {/* API */}
      <section className="mb-12">
        <h2 className="text-2xl font-semibold mb-4">Persist API</h2>
        <CodeBlock
          code={`import type { PersistAPI } from '@oxog/formkeeper/plugins'

const persist = form.getPlugin<PersistAPI>('persist')!

// Manual save (normally saved debounced after each change and on beforeunload)
persist.save()

// Load stored values into the form again (done automatically on install)
persist.load()

// Clear stored data
persist.clear()

// Check if data exists
const hasData = persist.hasPersistedData()

// Get raw stored data (the JSON string)
const data = persist.getPersistedData()`}
          language="typescript"
        />
      </section>

      {/* Examples */}
      <section className="mb-12">
        <h2 className="text-2xl font-semibold mb-4">Examples</h2>

        <h3 className="text-xl font-semibold mb-3">Session Storage</h3>
        <CodeBlock
          code={`PersistPlugin({
  key: 'my-form',
  storage: 'session',  // sessionStorage: cleared when the tab closes
})`}
          language="typescript"
        />

        <h3 className="text-xl font-semibold mb-3 mt-6">Selective Persistence</h3>
        <CodeBlock
          code={`// Only persist specific fields
PersistPlugin({
  key: 'checkout',
  include: ['name', 'address', 'city'],
})

// Or exclude sensitive fields
PersistPlugin({
  key: 'checkout',
  exclude: ['cardNumber', 'cvv'],
})`}
          language="typescript"
        />

        <h3 className="text-xl font-semibold mb-3 mt-6">Custom Serialization</h3>
        <CodeBlock
          code={`// Wrap the stored values, e.g. to version them
PersistPlugin({
  key: 'profile-form',
  serialize: (values) => JSON.stringify({ v: 2, values }),
  deserialize: (data) => {
    const parsed = JSON.parse(data)
    return parsed.v === 2 ? parsed.values : {}
  },
})

// Note: with a custom serialize, include/exclude are not applied
// (they filter the values passed to the built-in JSON serializer)`}
          language="typescript"
        />
      </section>

      {/* Next Steps */}
      <section>
        <h2 className="text-2xl font-semibold mb-4">Next Steps</h2>
        <div className="flex flex-wrap gap-4">
          <Button asChild>
            <Link to="/docs/plugins/autosave">
              Autosave Plugin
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
