import { CodeBlock } from '@/components/code/CodeBlock'

export default function AsyncValidation() {
  return (
    <div className="prose prose-invert max-w-none">
      <h1>Async Validation</h1>
      <p className="lead">
        Implement server-side validation, availability checks, and complex async validators.
      </p>

      <h2>Basic Async Validation</h2>
      <CodeBlock language="tsx">{`import { useField } from '@oxog/formkeeper/react'

function EmailField() {
  const { register, error, touched, validating } = useField('email', {
    required: 'Email is required',
    pattern: {
      value: /^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/,
      message: 'Invalid email format'
    },
    // Async validation
    validate: async (value) => {
      if (!value) return true

      // Check email availability
      const response = await fetch(\`/api/check-email?email=\${value}\`)
      const { available } = await response.json()

      return available || 'This email is already registered'
    }
  })

  return (
    <div className="form-group">
      <label>Email</label>
      <div className="input-wrapper">
        <input {...register()} type="email" />
        {validating && <span className="loading-spinner" />}
      </div>
      {touched && error && <span className="error">{error}</span>}
    </div>
  )
}`}</CodeBlock>

      <h2>Debounced Validation</h2>
      <p>
        FormKeeper does not debounce validators. To limit API calls while the user
        types, wait inside the validator and use the <code>AbortSignal</code> it receives:
      </p>

      <CodeBlock language="typescript">{`import { createForm } from '@oxog/formkeeper'

const form = createForm({
  initialValues: { username: '' },
  mode: 'onChange',
  onSubmit: async (values) => console.log(values)
})

// Resolves true after ms, or false as soon as the signal is aborted
function settle(ms: number, signal?: AbortSignal): Promise<boolean> {
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(true), ms)
    signal?.addEventListener('abort', () => {
      clearTimeout(timer)
      resolve(false)
    })
  })
}

form.register('username', {
  // The signal is aborted when a newer validation of this field starts
  // (e.g. the next keystroke), so only the last value reaches the API
  validate: async (value, formValues, signal) => {
    if (!value || value.length < 3) return true
    if (!(await settle(300, signal))) return true // superseded: result is ignored

    try {
      const response = await fetch(\`/api/check-username?q=\${encodeURIComponent(value)}\`, { signal })
      const { available } = await response.json()
      return available || 'Username taken'
    } catch (error) {
      if (signal?.aborted) return true // aborted request: the newer run decides
      throw error // becomes the field error and an 'error' event
    }
  }
})`}</CodeBlock>

      <h2>Aborting Previous Requests</h2>
      <CodeBlock language="typescript">{`// FormKeeper aborts the previous run itself: pass the signal to fetch()
form.register('email', {
  validate: async (email, formValues, signal) => {
    try {
      const response = await fetch(
        \`/api/check-email?email=\${encodeURIComponent(email)}\`,
        { signal }
      )
      const { available } = await response.json()
      return available || 'Email already registered'
    } catch (error) {
      if (signal?.aborted) return true // ignored: a newer validation is running
      throw error
    }
  }
})`}</CodeBlock>

      <h2>Multiple Async Validators</h2>
      <CodeBlock language="tsx">{`function UsernameField() {
  const { register, error, touched, validating } = useField('username', {
    validate: {
      // Validators run in this order; the first error wins
      minLength: (value) => value.length >= 3 || 'Min 3 characters',
      pattern: (value) => /^[a-z0-9_]+$/i.test(value) || 'Letters, numbers, underscore only',

      // Async validators (the field's validating flag is true meanwhile)
      available: async (value) => {
        if (value.length < 3) return true // Skip if too short

        const response = await fetch(\`/api/username/\${value}\`)
        const { available } = await response.json()
        return available || 'Username taken'
      },

      notBanned: async (value) => {
        const response = await fetch('/api/banned-usernames')
        const { banned } = await response.json()
        return !banned.includes(value.toLowerCase()) || 'This username is not allowed'
      }
    }
  })

  return (
    <div className="form-group">
      <label>Username</label>
      <input {...register()} />
      {validating && <span>Checking availability...</span>}
      {touched && error && <span className="error">{error}</span>}
    </div>
  )
}`}</CodeBlock>

      <h2>Validation Status Indicator</h2>
      <CodeBlock language="tsx">{`function FieldWithStatus({ name, label, rules }: {
  name: string
  label: string
  rules?: ValidationRules
}) {
  const field = useField(name, rules)

  const getStatusIcon = () => {
    if (field.validating) return '⏳'
    if (field.touched && field.error) return '❌'
    if (field.touched && !field.error && field.value) return '✅'
    return null
  }

  return (
    <div className="form-group">
      <label>{label}</label>
      <div className="input-with-status">
        <input {...field.register()} />
        <span className="status-icon">{getStatusIcon()}</span>
      </div>
      {field.touched && field.error && (
        <span className="error">{field.error}</span>
      )}
    </div>
  )
}`}</CodeBlock>

      <h2>Validation with Loading State</h2>
      <CodeBlock language="tsx">{`function AsyncFormField({ name, validateAsync }: {
  name: string
  validateAsync: (value: string) => Promise<string | true>
}) {
  // useField exposes the validating flag of the field
  const field = useField(name, {
    validate: (value) => validateAsync(value)
  })

  return (
    <div className="form-group">
      <input {...field.register()} aria-busy={field.validating} />
      {field.validating && <LoadingSpinner />}
      {field.error && <ErrorMessage>{field.error}</ErrorMessage>}
    </div>
  )
}`}</CodeBlock>

      <h2>Server-Side Validation on Submit</h2>
      <CodeBlock language="tsx">{`function RegistrationForm() {
  const form = useForm({
    initialValues: { email: '', password: '' },
    onSubmit: async (values) => {
      form.clearError('root')
      try {
        await api.register(values)
      } catch (error: any) {
        // Handle server validation errors
        if (error.response?.status === 400) {
          const { errors } = error.response.data
          // Set errors from server
          Object.entries(errors).forEach(([field, message]) => {
            form.setError(field, message as string)
          })
        } else {
          // Generic error (manual errors do not block the next submit)
          form.setError('root', 'Registration failed. Please try again.')
        }
      }
    }
  })

  const rootError = form.getError('root')

  return (
    <FormProvider form={form}>
      <form onSubmit={(e) => { e.preventDefault(); form.handleSubmit() }}>
        {rootError && (
          <div className="error-banner">{rootError}</div>
        )}
        <EmailField />
        <PasswordField />
        <button type="submit" disabled={form.formState.isSubmitting}>
          {form.formState.isSubmitting ? 'Registering...' : 'Register'}
        </button>
      </form>
    </FormProvider>
  )
}`}</CodeBlock>

      <h2>Cross-Field Async Validation</h2>
      <CodeBlock language="tsx">{`function PasswordFields() {
  const password = useField('password', {
    required: 'Password is required',
    minLength: { value: 8, message: 'Min 8 characters' }
  })

  const confirmPassword = useField('confirmPassword', {
    validate: async (value, formValues) => {
      // Sync check first
      if (value !== formValues.password) {
        return 'Passwords must match'
      }

      // Async password strength check
      const response = await fetch('/api/check-password-strength', {
        method: 'POST',
        body: JSON.stringify({ password: value })
      })
      const { score, feedback } = await response.json()

      if (score < 3) {
        return \`Weak password: \${feedback}\`
      }

      return true
    },
    deps: ['password'] // Re-validate when password changes
  })

  return (
    <>
      <div className="form-group">
        <label>Password</label>
        <input {...password.register()} type="password" />
      </div>
      <div className="form-group">
        <label>Confirm Password</label>
        <input {...confirmPassword.register()} type="password" />
        {confirmPassword.validating && <span>Checking...</span>}
      </div>
    </>
  )
}`}</CodeBlock>

      <h2>Caching Validation Results</h2>
      <CodeBlock language="typescript">{`const validationCache = new Map<string, { result: boolean; timestamp: number }>()
const CACHE_TTL = 30000 // 30 seconds

async function cachedValidation(
  key: string,
  validateFn: () => Promise<string | true>
): Promise<string | true> {
  const cached = validationCache.get(key)

  if (cached && Date.now() - cached.timestamp < CACHE_TTL) {
    return cached.result ? true : 'Already checked and taken'
  }

  const result = await validateFn()
  validationCache.set(key, {
    result: result === true,
    timestamp: Date.now()
  })

  return result
}

// Usage
form.register('email', {
  validate: (value) => cachedValidation(
    \`email:\${value}\`,
    () => checkEmailAvailability(value)
  )
})`}</CodeBlock>
    </div>
  )
}
