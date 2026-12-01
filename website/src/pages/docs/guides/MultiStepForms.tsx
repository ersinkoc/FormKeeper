import { CodeBlock } from '@/components/code/CodeBlock'

export default function MultiStepForms() {
  return (
    <div className="prose prose-invert max-w-none">
      <h1>Multi-Step Forms</h1>
      <p className="lead">
        Build wizard-style forms with step navigation, validation, and progress tracking.
      </p>

      <h2>Overview</h2>
      <p>
        Multi-step forms (wizards) break complex forms into manageable steps.
        FormKeeper's Wizard plugin provides navigation, per-step validation,
        and progress tracking out of the box.
      </p>

      <h2>Basic Setup</h2>
      <CodeBlock language="tsx">{`import { useEffect, useState } from 'react'
import { useForm, FormProvider } from '@oxog/formkeeper/react'
import { createWizardPlugin, type WizardAPI } from '@oxog/formkeeper/plugins'

function CheckoutWizard() {
  const form = useForm({
    initialValues: {
      // Step 1: Personal
      name: '',
      email: '',
      // Step 2: Shipping
      address: '',
      city: '',
      // Step 3: Payment
      cardNumber: '',
      expiry: ''
    },
    plugins: [
      createWizardPlugin({
        steps: [
          { id: 'personal', title: 'Personal Info', fields: ['name', 'email'] },
          { id: 'shipping', title: 'Shipping', fields: ['address', 'city'] },
          { id: 'payment', title: 'Payment', fields: ['cardNumber', 'expiry'] }
        ],
        validateOnNext: true // default
      })
    ],
    onSubmit: async (values) => {
      await submitOrder(values)
    }
  })

  const wizard = form.getPlugin<WizardAPI>('wizard')!

  // The wizard emits 'step-change' (not a form state change): keep the
  // current step in React state so the component re-renders
  const [step, setStep] = useState(wizard.getCurrentStep())
  useEffect(() => form.on('step-change', (event) => setStep(event.to)), [form])

  return (
    <FormProvider form={form}>
      <form onSubmit={(e) => { e.preventDefault(); form.handleSubmit() }}>
        <WizardSteps wizard={wizard} step={step} />
        <WizardContent wizard={wizard} step={step} />
        <WizardNavigation wizard={wizard} step={step} />
      </form>
    </FormProvider>
  )
}`}</CodeBlock>

      <h2>Step Progress Indicator</h2>
      <CodeBlock language="tsx">{`import type { WizardAPI } from '@oxog/formkeeper/plugins'

interface WizardProps {
  wizard: WizardAPI
  step: number // current step index, re-rendered on 'step-change'
}

function WizardSteps({ wizard, step }: WizardProps) {
  return (
    <div className="wizard-steps">
      {wizard.getSteps().map((s, index) => (
        <button
          key={s.id}
          type="button"
          className={\`step \${
            step === index ? 'active' :
            wizard.isStepCompleted(index) ? 'completed' : ''
          }\`}
          // goToStep validates the current step when moving forward
          onClick={() => wizard.goToStep(index)}
        >
          <span className="step-number">{index + 1}</span>
          <span className="step-label">{s.title}</span>
        </button>
      ))}

      {/* Progress bar */}
      <div className="progress-bar">
        <div
          className="progress-fill"
          style={{ width: \`\${wizard.getProgress()}%\` }}
        />
      </div>
    </div>
  )
}`}</CodeBlock>

      <h2>Step Content</h2>
      <CodeBlock language="tsx">{`import { useField } from '@oxog/formkeeper/react'

function WizardContent({ wizard, step }: WizardProps) {
  const { id } = wizard.getSteps()[step]

  return (
    <div className="wizard-content">
      {id === 'personal' && <PersonalStep />}
      {id === 'shipping' && <ShippingStep />}
      {id === 'payment' && <PaymentStep />}
    </div>
  )
}

function PersonalStep() {
  const name = useField('name', { required: 'Name is required' })
  const email = useField('email', {
    required: 'Email is required',
    pattern: { value: /^[^\\s@]+@[^\\s@]+$/, message: 'Invalid email' }
  })

  return (
    <div className="step-content">
      <h2>Personal Information</h2>
      <div className="form-group">
        <label>Full Name</label>
        <input {...name.register()} />
        {name.touched && name.error && <span className="error">{name.error}</span>}
      </div>
      <div className="form-group">
        <label>Email</label>
        <input {...email.register()} type="email" />
        {email.touched && email.error && <span className="error">{email.error}</span>}
      </div>
    </div>
  )
}`}</CodeBlock>

      <h2>Navigation Controls</h2>
      <CodeBlock language="tsx">{`import { useFormContext, useFormState } from '@oxog/formkeeper/react'

function WizardNavigation({ wizard, step }: WizardProps) {
  const form = useFormContext()
  const { isSubmitting } = useFormState({ select: ['isSubmitting'] })

  const handleNext = async () => {
    const canProceed = await wizard.next()
    if (!canProceed) {
      // Validation failed: mark the step's fields touched so errors show
      wizard.getSteps()[step].fields.forEach((name) => form.setTouched(name))
    }
  }

  return (
    <div className="wizard-navigation">
      <button
        type="button"
        onClick={() => wizard.back()}
        disabled={!wizard.canGoBack()}
        className="btn-secondary"
      >
        Previous
      </button>

      {wizard.isLastStep() ? (
        <button
          type="submit"
          disabled={isSubmitting}
          className="btn-primary"
        >
          {isSubmitting ? 'Submitting...' : 'Complete Order'}
        </button>
      ) : (
        <button
          type="button"
          onClick={handleNext}
          className="btn-primary"
        >
          Next
        </button>
      )}
    </div>
  )
}`}</CodeBlock>

      <h2>Custom Step Validation</h2>
      <CodeBlock language="typescript">{`createWizardPlugin({
  steps: [
    {
      id: 'personal',
      title: 'Personal Info',
      fields: ['name', 'email'],
      // Extra check, run by next()/goToStep() before the field validation
      validate: async () => {
        const emailAvailable = await checkEmailAvailability()
        return emailAvailable
      }
    },
    {
      id: 'shipping',
      title: 'Shipping',
      fields: ['address', 'city']
    }
  ]
})`}</CodeBlock>

      <h2>Navigation Options</h2>
      <CodeBlock language="typescript">{`// Default: next()/goToStep() validate the current step before moving forward,
// back()/goToStep() can always go back
createWizardPlugin({
  steps,
  validateOnNext: true,
  allowBack: true
})

// Free navigation: move forward without validating
// (submit() still validates all registered fields)
createWizardPlugin({
  steps,
  validateOnNext: false
})

// One-way wizard: no going back
createWizardPlugin({
  steps,
  allowBack: false
})

// Start on another step (e.g. one you saved yourself)
createWizardPlugin({
  steps,
  initialStep: Number(sessionStorage.getItem('checkout-step') ?? 0)
})`}</CodeBlock>

      <h2>Persisting Wizard State</h2>
      <CodeBlock language="tsx">{`import { useEffect } from 'react'
import { useForm } from '@oxog/formkeeper/react'
import { createWizardPlugin, createPersistPlugin } from '@oxog/formkeeper/plugins'

const form = useForm({
  initialValues: { /* ... */ },
  plugins: [
    createWizardPlugin({
      steps,
      initialStep: Number(sessionStorage.getItem('checkout-step') ?? 0)
    }),
    // Restores the saved values when the form is created
    createPersistPlugin({
      key: 'checkout-wizard',
      storage: 'session',
      exclude: ['cardNumber', 'expiry'] // never store payment data
    })
  ],
  onSubmit: async (values) => { /* ... */ }
})

// The persist plugin stores values only: save the step index yourself
useEffect(
  () =>
    form.on('step-change', (event) => {
      sessionStorage.setItem('checkout-step', String(event.to))
    }),
  [form]
)`}</CodeBlock>

      <h2>Step Completion Status</h2>
      <CodeBlock language="tsx">{`function StepStatus({ wizard }: { wizard: WizardAPI }) {
  const steps = wizard.getSteps()
  const completed = steps.filter((_, index) => wizard.isStepCompleted(index))

  return (
    <div className="step-status">
      {steps.map((step, index) => (
        <div key={step.id} className="step-item">
          <span className={wizard.isStepCompleted(index) ? 'complete' : ''}>
            {step.title}
          </span>
          {wizard.isStepCompleted(index) && <span>✓</span>}
        </div>
      ))}
      <div className="completed-count">
        Completed: {completed.length} / {steps.length}
      </div>
    </div>
  )
}`}</CodeBlock>

      <h2>Complete Example</h2>
      <p>
        See the complete checkout wizard on the{' '}
        <a href="/docs/plugins/wizard">Wizard Plugin</a> page.
      </p>
    </div>
  )
}
