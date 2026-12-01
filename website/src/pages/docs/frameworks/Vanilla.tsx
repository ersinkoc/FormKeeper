import { Link } from 'react-router-dom'
import { ArrowRight } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { CodeBlock } from '@/components/code/CodeBlock'

export function VanillaFramework() {
  return (
    <div className="max-w-4xl">
      <h1 className="text-4xl font-bold mb-4">Vanilla JavaScript</h1>
      <p className="text-lg text-muted-foreground mb-8">
        Use FormKeeper without any framework: <code>createForm()</code> gives you
        handlers to attach to DOM elements and events to update your UI.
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

      {/* Basic Usage */}
      <section className="mb-12">
        <h2 className="text-2xl font-semibold mb-4">Basic Usage</h2>
        <CodeBlock
          code={`import { createForm } from '@oxog/formkeeper'

const form = createForm({
  initialValues: {
    email: '',
    password: '',
  },
  onSubmit: async (values) => {
    console.log('Submitted:', values)
  },
})

// Get DOM elements
const formEl = document.getElementById('login-form') as HTMLFormElement
const emailInput = document.getElementById('email') as HTMLInputElement
const passwordInput = document.getElementById('password') as HTMLInputElement
const submitBtn = document.getElementById('submit-btn') as HTMLButtonElement

// Register fields
const emailField = form.register('email', {
  required: 'Email is required',
  pattern: { value: /^\\S+@\\S+$/, message: 'Invalid email' },
})
const passwordField = form.register('password', {
  required: 'Password is required',
  minLength: { value: 8, message: 'Min 8 characters' },
})

// Bind to DOM: onChange reads event.target.value, onBlur marks the field touched
emailInput.value = emailField.value
emailInput.addEventListener('input', emailField.onChange)
emailInput.addEventListener('blur', emailField.onBlur)
emailField.ref(emailInput) // lets setFocus()/shouldFocusError focus it

passwordInput.value = passwordField.value
passwordInput.addEventListener('input', passwordField.onChange)
passwordInput.addEventListener('blur', passwordField.onBlur)
passwordField.ref(passwordInput)

// Handle submit (handleSubmit calls preventDefault)
formEl.addEventListener('submit', form.handleSubmit)`}
          language="typescript"
          filename="login-form.ts"
        />
      </section>

      {/* Subscribing to Changes */}
      <section className="mb-12">
        <h2 className="text-2xl font-semibold mb-4">Subscribing to Changes</h2>
        <p className="text-muted-foreground mb-4">
          Use subscriptions to react to state changes:
        </p>

        <CodeBlock
          code={`// Every change of values, errors, touched/dirty flags or submit status
// emits 'state-change' with the full form state
form.on('state-change', ({ state }) => {
  // Field UI
  const errorEl = document.getElementById('email-error')!
  const error = form.getError('email')
  if (form.isTouched('email') && error) {
    errorEl.textContent = error
    errorEl.style.display = 'block'
    emailInput.classList.add('error')
  } else {
    errorEl.style.display = 'none'
    emailInput.classList.remove('error')
  }

  // Form UI
  submitBtn.disabled = state.isSubmitting
  submitBtn.textContent = state.isSubmitting ? 'Submitting...' : 'Submit'
})

// Watch specific values
form.watch('email', (value, prevValue) => {
  console.log('Email changed:', prevValue, '->', value)
})`}
          language="typescript"
        />
      </section>

      {/* Field Array */}
      <section className="mb-12">
        <h2 className="text-2xl font-semibold mb-4">Dynamic Arrays</h2>
        <CodeBlock
          code={`import { createForm } from '@oxog/formkeeper'

const form = createForm({
  initialValues: {
    items: [{ name: '' }],
  },
  onSubmit: (values) => console.log(values),
})

const itemsArray = form.useFieldArray('items')
const container = document.getElementById('items-container')!

// Render the current items (itemsArray.fields always holds the current list)
function renderItems() {
  container.replaceChildren() // Clear safely

  itemsArray.fields.forEach((field, index) => {
    const div = document.createElement('div')
    div.className = 'item-row'

    // Create input element safely
    const input = document.createElement('input')
    input.type = 'text'

    // Create remove button safely
    const removeBtn = document.createElement('button')
    removeBtn.type = 'button'
    removeBtn.textContent = 'Remove'

    div.appendChild(input)
    div.appendChild(removeBtn)
    container.appendChild(div)

    // Bind input
    const registration = form.register(\`items.\${index}.name\`, { required: 'Name is required' })
    input.value = registration.value
    input.addEventListener('input', registration.onChange)
    input.addEventListener('blur', registration.onBlur)

    // Bind remove button
    removeBtn.addEventListener('click', () => {
      itemsArray.remove(index)
      renderItems()
    })
  })
}

// Add item button
document.getElementById('add-item')!.addEventListener('click', () => {
  itemsArray.append({ name: '' })
  renderItems()
})

renderItems()`}
          language="typescript"
        />
      </section>

      {/* Complete Example */}
      <section className="mb-12">
        <h2 className="text-2xl font-semibold mb-4">Complete Example</h2>
        <CodeBlock
          code={`<!-- contact-form.html -->
<form id="contact-form">
  <div>
    <label for="name">Name</label>
    <input type="text" id="name" />
    <span id="name-error" class="error-message hidden"></span>
  </div>

  <div>
    <label for="email">Email</label>
    <input type="email" id="email" />
    <span id="email-error" class="error-message hidden"></span>
  </div>

  <div>
    <label for="message">Message</label>
    <textarea id="message" rows="4"></textarea>
    <span id="message-error" class="error-message hidden"></span>
  </div>

  <button type="submit" id="submit-btn">Send Message</button>
</form>`}
          language="html"
          filename="contact-form.html"
        />

        <CodeBlock
          code={`// contact-form.ts
import { createForm, type ValidationRules } from '@oxog/formkeeper'

const form = createForm({
  initialValues: {
    name: '',
    email: '',
    message: '',
  },
  onSubmit: async (values) => {
    await fetch('/api/contact', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(values),
    })
    alert('Message sent!')
    form.reset()
  },
})

// Helper to bind a field to its input and error element
function bindField(name: 'name' | 'email' | 'message', rules: ValidationRules) {
  const input = document.getElementById(name) as HTMLInputElement | HTMLTextAreaElement
  const errorEl = document.getElementById(name + '-error')!
  const field = form.register(name, rules)

  input.value = field.value
  input.addEventListener('input', field.onChange)
  input.addEventListener('blur', field.onBlur)
  field.ref(input)

  form.on('state-change', () => {
    const error = form.getError(name)
    if (input.value !== form.getValues(name)) input.value = form.getValues(name) // e.g. after reset()
    if (form.isTouched(name) && error) {
      input.classList.add('error')
      errorEl.textContent = error
      errorEl.classList.remove('hidden')
    } else {
      input.classList.remove('error')
      errorEl.classList.add('hidden')
    }
  })
}

// Bind all fields
bindField('name', {
  required: 'Name is required',
  minLength: { value: 2, message: 'Min 2 characters' },
})
bindField('email', {
  required: 'Email is required',
  pattern: { value: /^\\S+@\\S+$/, message: 'Invalid email' },
})
bindField('message', {
  required: 'Message is required',
  minLength: { value: 10, message: 'Min 10 characters' },
})

// Bind form submit (handleSubmit calls preventDefault)
const formEl = document.getElementById('contact-form') as HTMLFormElement
const submitBtn = document.getElementById('submit-btn') as HTMLButtonElement
formEl.addEventListener('submit', form.handleSubmit)

// Update button state
form.on('state-change', ({ state }) => {
  submitBtn.disabled = state.isSubmitting
  submitBtn.textContent = state.isSubmitting
    ? 'Sending...'
    : 'Send Message'
})`}
          language="typescript"
          filename="contact-form.ts"
        />
      </section>

      {/* Next Steps */}
      <section>
        <h2 className="text-2xl font-semibold mb-4">Next Steps</h2>
        <div className="flex flex-wrap gap-4">
          <Button asChild>
            <Link to="/docs/frameworks/react">
              React Guide
              <ArrowRight className="w-4 h-4 ml-2" />
            </Link>
          </Button>
          <Button variant="outline" asChild>
            <Link to="/docs/api/create-form">API Reference</Link>
          </Button>
        </div>
      </section>
    </div>
  )
}
