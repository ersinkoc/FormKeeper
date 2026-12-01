import { Link } from 'react-router-dom'
import { ArrowRight } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { CodeBlock } from '@/components/code/CodeBlock'
import { Card, CardContent } from '@/components/ui/card'
import { AlertTriangle } from 'lucide-react'

export function DevToolsPlugin() {
  return (
    <div className="max-w-4xl">
      <h1 className="text-4xl font-bold mb-4">DevTools Plugin</h1>
      <p className="text-lg text-muted-foreground mb-8">
        Debug forms with an event log, state snapshots and JSON export/import.
      </p>

      {/* Setup */}
      <section className="mb-12">
        <h2 className="text-2xl font-semibold mb-4">Setup</h2>
        <CodeBlock
          code={`import { useForm } from '@oxog/formkeeper/react'
import { DevToolsPlugin } from '@oxog/formkeeper/plugins'

const isDev = process.env.NODE_ENV !== 'production'

const form = useForm({
  initialValues: {
    name: '',
    email: '',
  },
  // Only add the plugin in development
  plugins: isDev
    ? [DevToolsPlugin({ logToConsole: true, maxLogs: 200 })]
    : [],
  onSubmit: (values) => console.log(values),
})`}
          language="typescript"
          filename="devtools-setup.ts"
        />

        <Card className="mt-4 border-yellow-500/20 bg-yellow-500/5">
          <CardContent className="flex gap-4 pt-6">
            <AlertTriangle className="w-5 h-5 text-yellow-500 shrink-0 mt-0.5" />
            <div>
              <h4 className="font-semibold mb-1">Production Warning</h4>
              <p className="text-sm text-muted-foreground">
                Do not add DevToolsPlugin in production builds: it keeps an event log and
                exposes the form's values on <code>window.__FORMKEEPER_DEVTOOLS__</code>.
                With <code>enabled: false</code> it records nothing and does not set the
                window global until <code>setEnabled(true)</code> is called.
              </p>
            </div>
          </CardContent>
        </Card>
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
                <td className="py-3 px-4 font-mono text-primary">enabled</td>
                <td className="py-3 px-4 font-mono">boolean</td>
                <td className="py-3 px-4">true</td>
                <td className="py-3 px-4 text-muted-foreground">Record log entries</td>
              </tr>
              <tr className="border-b">
                <td className="py-3 px-4 font-mono text-primary">maxLogs</td>
                <td className="py-3 px-4 font-mono">number</td>
                <td className="py-3 px-4">100</td>
                <td className="py-3 px-4 text-muted-foreground">Log entries to keep</td>
              </tr>
              <tr className="border-b">
                <td className="py-3 px-4 font-mono text-primary">logToConsole</td>
                <td className="py-3 px-4 font-mono">boolean</td>
                <td className="py-3 px-4">false</td>
                <td className="py-3 px-4 text-muted-foreground">Also console.log every entry</td>
              </tr>
              <tr className="border-b">
                <td className="py-3 px-4 font-mono text-primary">logger</td>
                <td className="py-3 px-4 font-mono">(entry) =&gt; void</td>
                <td className="py-3 px-4">-</td>
                <td className="py-3 px-4 text-muted-foreground">Custom logger called for every entry</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      {/* API */}
      <section className="mb-12">
        <h2 className="text-2xl font-semibold mb-4">DevTools API</h2>
        <CodeBlock
          code={`import type { DevToolsAPI } from '@oxog/formkeeper/plugins'

const devtools = form.getPlugin<DevToolsAPI>('devtools')!

// Event log: one entry per form event (register, change, blur, validate, submit, ...)
const logs = devtools.getLogs()
// [{ timestamp: 1704067200000, type: 'change', data: { type: 'change', name: 'name', value: 'John', ... } }, ...]

// Current state
const snapshot = devtools.getSnapshot()
// { timestamp, values, errors, touched, dirty, isValid, isSubmitting, submitCount }

// Snapshots taken on submit, submit-success, submit-error and reset (last 20)
const snapshots = devtools.getSnapshots()

// Export / import values as JSON
const json = devtools.exportJSON()   // { values, defaultValues, timestamp }
devtools.importJSON(json)            // sets the values from the JSON

// Clear logs and snapshots
devtools.clearLogs()

// Pause / resume logging
devtools.setEnabled(false)
devtools.isEnabled()`}
          language="typescript"
        />
      </section>

      {/* Console Output */}
      <section className="mb-12">
        <h2 className="text-2xl font-semibold mb-4">Console Output</h2>
        <p className="text-muted-foreground mb-4">
          With <code>logToConsole: true</code> every log entry is printed as <code>[FormKeeper type] data</code>:
        </p>

        <CodeBlock
          code={`// Example console output with logToConsole: true
[FormKeeper plugin-installed] { name: 'devtools' }
[FormKeeper register] { type: 'register', name: 'name', ... }
[FormKeeper change] { type: 'change', name: 'name', value: 'John', prevValue: '', ... }
[FormKeeper blur] { type: 'blur', name: 'name', ... }
[FormKeeper submit] { type: 'submit', values: { ... }, ... }
[FormKeeper validate] { type: 'validate', errors: {}, isValid: true, ... }
[FormKeeper submit-success] { type: 'submit-success', values: { ... }, ... }`}
          language="text"
        />
      </section>

      {/* Browser Console */}
      <section className="mb-12">
        <h2 className="text-2xl font-semibold mb-4">Browser Console</h2>
        <p className="text-muted-foreground mb-4">
          Inspect a form from the browser console:
        </p>

        <CodeBlock
          code={`// In the browser console: the DevTools API of the most recently
// created form with the plugin is exposed on window
const devtools = window.__FORMKEEPER_DEVTOOLS__

// Inspect the current state
devtools.getSnapshot()

// View the event log
devtools.getLogs().forEach((entry, i) => {
  console.log(i, entry.type, entry.data)
})

// Load values (e.g. copied from a bug report)
devtools.importJSON('{"values":{"name":"John","email":"john@example.com"}}')`}
          language="javascript"
        />
      </section>

      {/* Next Steps */}
      <section>
        <h2 className="text-2xl font-semibold mb-4">Next Steps</h2>
        <div className="flex flex-wrap gap-4">
          <Button asChild>
            <Link to="/docs/plugins">
              All Plugins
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
