import { CodeBlock } from '@/components/code/CodeBlock'

export default function Types() {
  return (
    <div className="max-w-4xl">
      <h1 className="text-4xl font-bold mb-4">TypeScript Types</h1>
      <p className="text-lg text-muted-foreground mb-8">
        Reference of the TypeScript types exported by FormKeeper.
      </p>

      <section className="mb-12">
        <h2 className="text-2xl font-semibold mb-4">Core Types</h2>

        <h3 className="text-xl font-semibold mb-3 mt-6">FormOptions</h3>
        <p className="text-muted-foreground mb-4">
          Configuration options for creating a form:
        </p>
        <CodeBlock
          code={`interface FormOptions<TValues extends FieldValues> {
  initialValues: TValues
  onSubmit: (values: TValues) => void | Promise<void>
  onError?: (errors: FormErrors<TValues>) => void
  validate?: (values: TValues) =>
    | FormErrors<TValues> | Record<string, string> | undefined | void
    | Promise<FormErrors<TValues> | Record<string, string> | undefined | void>
  mode?: ValidationMode
  reValidateMode?: ValidationMode
  shouldFocusError?: boolean
  shouldUnregister?: boolean
  /** @deprecated Not implemented: has no effect */
  delayError?: number
  plugins?: Plugin<TValues>[]
}

type ValidationMode = 'onSubmit' | 'onBlur' | 'onChange' | 'onTouched' | 'all'`}
          language="typescript"
        />

        <h3 className="text-xl font-semibold mb-3 mt-8">FieldValues</h3>
        <p className="text-muted-foreground mb-4">
          Base type for form values - any object with string keys:
        </p>
        <CodeBlock
          code={`type FieldValues = Record<string, any>`}
          language="typescript"
        />

        <h3 className="text-xl font-semibold mb-3 mt-8">FieldPath</h3>
        <p className="text-muted-foreground mb-4">
          Field paths are strings in dot notation:
        </p>
        <CodeBlock
          code={`// Field paths are plain strings in dot notation:
// 'email', 'user.profile.name', 'items.0.name' (or 'items[0].name')
type FieldPath<TValues extends FieldValues = FieldValues> = string

// Paths are not checked against your value type, and getValues(name)
// returns any: annotate the result when you need a precise type
const city: string = form.getValues('contact.address.city')`}
          language="typescript"
        />
      </section>

      <section className="mb-12">
        <h2 className="text-2xl font-semibold mb-4">Validation Types</h2>

        <h3 className="text-xl font-semibold mb-3">ValidationRules</h3>
        <p className="text-muted-foreground mb-4">
          Rules that can be applied to field registration:
        </p>
        <CodeBlock
          code={`interface ValidationRules<TValue = any> {
  required?: boolean | string
  min?: number | { value: number; message: string }
  max?: number | { value: number; message: string }
  minLength?: number | { value: number; message: string }
  maxLength?: number | { value: number; message: string }
  pattern?: RegExp | { value: RegExp; message: string }
  validate?: ValidateFn<TValue> | Record<string, ValidateFn<TValue>>
  deps?: string[] // fields whose changes re-validate this one
}

type ValidateFn<TValue = any> = (
  value: TValue,
  formValues: FieldValues,
  signal?: AbortSignal // aborted when a newer validation of the field starts
) => ValidateResult | Promise<ValidateResult>

// true / undefined / '' = valid, false = 'Validation failed', string = error message
type ValidateResult = boolean | string | undefined`}
          language="typescript"
        />

        <h3 className="text-xl font-semibold mb-3 mt-8">FormErrors</h3>
        <p className="text-muted-foreground mb-4">
          Error object structure matching form values:
        </p>
        <CodeBlock
          code={`type FormErrors<TValues> = {
  [K in keyof TValues]?: TValues[K] extends object
    ? FormErrors<TValues[K]>
    : string
}`}
          language="typescript"
        />
      </section>

      <section className="mb-12">
        <h2 className="text-2xl font-semibold mb-4">Field Types</h2>

        <h3 className="text-xl font-semibold mb-3">FieldRegistration</h3>
        <p className="text-muted-foreground mb-4">
          Return value from <code className="text-primary">register()</code>:
        </p>
        <CodeBlock
          code={`interface FieldRegistration {
  name: string
  ref: (element: HTMLElement | null) => void
  onChange: (event: any) => void // DOM/React event or a plain value
  onBlur: (event?: any) => void
  onFocus: (event?: any) => void
  value: any
  disabled?: boolean
}`}
          language="typescript"
        />

        <h3 className="text-xl font-semibold mb-3 mt-8">TouchedFields & DirtyFields</h3>
        <p className="text-muted-foreground mb-4">
          Track which fields have been touched or modified:
        </p>
        <CodeBlock
          code={`type TouchedFields<TValues> = {
  [K in keyof TValues]?: TValues[K] extends object
    ? TouchedFields<TValues[K]>
    : boolean
}

type DirtyFields<TValues> = {
  [K in keyof TValues]?: TValues[K] extends object
    ? DirtyFields<TValues[K]>
    : boolean
}`}
          language="typescript"
        />
      </section>

      <section className="mb-12">
        <h2 className="text-2xl font-semibold mb-4">Array Field Types</h2>

        <h3 className="text-xl font-semibold mb-3">FieldArrayReturn</h3>
        <p className="text-muted-foreground mb-4">
          Return value from <code className="text-primary">useFieldArray()</code>:
        </p>
        <CodeBlock
          code={`interface FieldArrayItem {
  id: string // stable key for React
  [key: string]: any // the item's fields (primitive items: { id, value })
}

interface FieldArrayOptions {
  shouldFocus?: boolean
  focusIndex?: number
  focusName?: string
}

interface FieldArrayReturn {
  fields: FieldArrayItem[]
  append: (value: any, options?: FieldArrayOptions) => void
  prepend: (value: any, options?: FieldArrayOptions) => void
  insert: (index: number, value: any, options?: FieldArrayOptions) => void
  remove: (index?: number | number[]) => void // no index: remove all
  swap: (indexA: number, indexB: number) => void
  move: (from: number, to: number) => void
  update: (index: number, value: any) => void
  replace: (values: any[]) => void
}`}
          language="typescript"
        />
      </section>

      <section className="mb-12">
        <h2 className="text-2xl font-semibold mb-4">Plugin Types</h2>

        <h3 className="text-xl font-semibold mb-3">Plugin</h3>
        <p className="text-muted-foreground mb-4">
          Interface for creating custom plugins:
        </p>
        <CodeBlock
          code={`interface Plugin<TValues extends FieldValues = FieldValues> {
  name: string // unique
  version: string
  type: 'core' | 'optional'
  install(kernel: any): void | Promise<void> // receives the form's Kernel
  uninstall(): void | Promise<void>
  hooks?: PluginHooks<TValues>
  api?: Record<string, unknown> // returned by form.getPlugin(name)
}`}
          language="typescript"
        />

        <h3 className="text-xl font-semibold mb-3 mt-8">PluginInfo</h3>
        <p className="text-muted-foreground mb-4">
          Information about installed plugins:
        </p>
        <CodeBlock
          code={`interface PluginInfo {
  name: string
  version: string
  type: 'core' | 'optional'
  enabled: boolean
}`}
          language="typescript"
        />
      </section>

      <section className="mb-12">
        <h2 className="text-2xl font-semibold mb-4">Event Types</h2>

        <h3 className="text-xl font-semibold mb-3">EventType</h3>
        <p className="text-muted-foreground mb-4">
          Available event types for the event bus:
        </p>
        <CodeBlock
          code={`type EventType =
  | 'register'
  | 'unregister'
  | 'change'
  | 'blur'
  | 'focus'
  | 'validate'
  | 'submit'
  | 'submit-success'
  | 'submit-error'
  | 'reset'
  | 'error'
  | 'state-change'
  | 'autosave'    // autosave plugin
  | 'step-change' // wizard plugin`}
          language="typescript"
        />

        <h3 className="text-xl font-semibold mb-3 mt-8">FormEvent</h3>
        <p className="text-muted-foreground mb-4">
          Event object structure:
        </p>
        <CodeBlock
          code={`// A union of one interface per event type, for example:
interface ChangeEvent {
  type: 'change'
  name: string
  value: any
  prevValue: any
  shouldValidate?: boolean
  timestamp: number
}

interface SubmitErrorEvent<TValues extends FieldValues> {
  type: 'submit-error'
  errors: FormErrors<TValues>
  timestamp: number
}

interface StateChangeEvent<TValues extends FieldValues> {
  type: 'state-change'
  state: FormState<TValues>
  timestamp: number
}

// form.on() narrows the event by its type
form.on('change', (event) => console.log(event.name, event.value))`}
          language="typescript"
        />
      </section>

      <section className="mb-12">
        <h2 className="text-2xl font-semibold mb-4">Utility Types</h2>

        <h3 className="text-xl font-semibold mb-3">DeepPartial</h3>
        <p className="text-muted-foreground mb-4">
          Make all properties optional recursively:
        </p>
        <CodeBlock
          code={`type DeepPartial<T> = T extends object
  ? { [P in keyof T]?: DeepPartial<T[P]> }
  : T`}
          language="typescript"
        />

        <h3 className="text-xl font-semibold mb-3 mt-8">Unsubscribe</h3>
        <p className="text-muted-foreground mb-4">
          Cleanup function returned by subscriptions:
        </p>
        <CodeBlock
          code={`type Unsubscribe = () => void

// Usage
const unsubscribe = form.watch('email', (value) => {
  console.log('Email changed:', value)
})

// Later, cleanup
unsubscribe()`}
          language="typescript"
        />
      </section>

      <section className="mb-12">
        <h2 className="text-2xl font-semibold mb-4">Importing Types</h2>
        <p className="text-muted-foreground mb-4">
          Core types are exported from the main package:
        </p>
        <CodeBlock
          code={`import type {
  FormOptions,
  FormState,
  FieldValues,
  FieldPath,
  ValidationRules,
  ValidationMode,
  ValidateFn,
  FormErrors,
  FieldRegistration,
  TouchedFields,
  DirtyFields,
  FieldArrayReturn,
  FieldArrayItem,
  Plugin,
  PluginHooks,
  EventType,
  FormEvent,
  DeepPartial,
  Unsubscribe,
  Form,
} from '@oxog/formkeeper'

// Plugin option/API types come from the plugins entry
import type { WizardAPI, PersistOptions } from '@oxog/formkeeper/plugins'`}
          language="typescript"
        />
      </section>
    </div>
  )
}
