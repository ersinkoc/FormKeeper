import { z } from 'zod'
import { z as z3 } from 'zod/v3'
import * as yup from 'yup'
import Joi from 'joi'
import { createForm } from '@/create-form'
import { createSchemaPlugin, zodAdapter, yupAdapter, joiAdapter } from '@/plugins'

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

const values = { user: { email: 'nope', name: '' }, items: [{ title: '' }] }

const zodSchema = z.object({
  user: z.object({
    email: z.string().email('Invalid email'),
    name: z.string().min(1, 'Name required').min(2, 'Too short'),
  }),
  items: z.array(z.object({ title: z.string().min(1, 'Title required') })),
})

// Zod 3 API (shipped by zod 4 as `zod/v3`): the adapter must keep working for zod 3 users
const zod3Schema = z3.object({
  user: z3.object({
    email: z3.string().email('Invalid email'),
    name: z3.string().min(1, 'Name required').min(2, 'Too short'),
  }),
  items: z3.array(z3.object({ title: z3.string().min(1, 'Title required') })),
})

const yupSchema = yup.object({
  user: yup.object({
    email: yup.string().email('Invalid email'),
    name: yup.string().required('Name required').min(2, 'Too short'),
  }),
  items: yup.array(yup.object({ title: yup.string().required('Title required') })),
})

const joiSchema = Joi.object({
  user: Joi.object({
    email: Joi.string().email().messages({ 'string.email': 'Invalid email' }),
    name: Joi.string()
      .min(2)
      .messages({ 'string.empty': 'Name required', 'string.min': 'Too short' }),
  }),
  items: Joi.array().items(
    Joi.object({ title: Joi.string().messages({ 'string.empty': 'Title required' }) })
  ),
})

describe.each([
  ['zod', zodAdapter(zodSchema)],
  ['zod v3', zodAdapter(zod3Schema)],
  ['yup', yupAdapter(yupSchema)],
  ['joi', joiAdapter(joiSchema)],
])('%s adapter', (_name, validator) => {
  it('maps nested and array paths to dot paths, first message wins', async () => {
    const result = await validator.validate(values)
    expect(result.success).toBe(false)
    expect(result.errors).toEqual({
      'user.email': 'Invalid email',
      'user.name': 'Name required',
      'items.0.title': 'Title required',
    })
  })

  it('validateField resolves nested paths with the form values', async () => {
    expect(await validator.validateField!('user.email', 'nope', values)).toEqual({
      success: false,
      errors: { 'user.email': 'Invalid email' },
    })
    expect(await validator.validateField!('items[0].title', '', values)).toEqual({
      success: false,
      errors: { 'items[0].title': 'Title required' },
    })
    const ok = { ...values, user: { email: 'ada@example.com', name: 'Ada' } }
    expect((await validator.validateField!('user.email', 'ada@example.com', ok)).success).toBe(true)
  })

  it('validateField without form values', async () => {
    const result = await validator.validateField!('user.email', 'nope')
    expect(result).toEqual({ success: false, errors: { 'user.email': 'Invalid email' } })
    expect((await validator.validateField!('user.email', 'ada@example.com')).success).toBe(true)
  })

  it('valid data passes', async () => {
    const ok = { user: { email: 'ada@example.com', name: 'Ada' }, items: [{ title: 't' }] }
    expect(await validator.validate(ok)).toEqual({ success: true })
  })

  it('blocks submit through the schema plugin and shows errors on registered fields', async () => {
    const onSubmit = vi.fn()
    const form = createForm({
      initialValues: structuredClone(values),
      onSubmit,
      plugins: [createSchemaPlugin({ validator })],
    })
    form.register('user.email')
    await form.submit()
    expect(onSubmit).not.toHaveBeenCalled()
    expect(form.getError('user.email')).toBe('Invalid email')
    expect(form.getError('items.0.title')).toBe('Title required')
    expect(form.isTouched('user.email')).toBe(true)

    form.setValues({ user: { email: 'ada@example.com', name: 'Ada' }, items: [{ title: 't' }] })
    await form.submit()
    expect(onSubmit).toHaveBeenCalledTimes(1)
    expect(form.getErrors()).toEqual({})
  })
})

describe('schema plugin triggers', () => {
  it('validates on blur by default and on change when enabled', async () => {
    const form = createForm({
      initialValues: { email: '' },
      onSubmit: vi.fn(),
      plugins: [
        createSchemaPlugin({
          validator: zodAdapter(z.object({ email: z.string().email('Invalid email') })),
          validateOnChange: true,
        }),
      ],
    })
    const field = form.register('email')
    field.onChange('x')
    await sleep(1)
    expect(form.getError('email')).toBe('Invalid email')
    field.onChange('ada@example.com')
    field.onBlur(undefined)
    await sleep(1)
    expect(form.getError('email')).toBeUndefined()
  })

  it('validateOnSubmit: false keeps the schema out of submit; api.validate replaces only its own errors', async () => {
    const onSubmit = vi.fn()
    const form = createForm({
      initialValues: { a: '', b: '' },
      onSubmit,
      plugins: [
        createSchemaPlugin({
          validator: zodAdapter(z.object({ a: z.string().min(1, 'A required'), b: z.string() })),
          validateOnSubmit: false,
          validateOnBlur: false,
        }),
      ],
    })
    await form.submit()
    expect(onSubmit).toHaveBeenCalledTimes(1)

    const schema = form.getPlugin<any>('schema')
    form.setError('b', 'server error')
    expect(await schema.validate()).toBe(false)
    expect(form.getErrors()).toEqual({ a: 'A required', b: 'server error' })
    form.setValue('a', 'x')
    expect(await schema.validate()).toBe(true)
    expect(form.getErrors()).toEqual({ b: 'server error' })

    expect(await schema.validateField('a')).toBe(true)
  })

  it('validators without validateField fall back to a full validation of that field', async () => {
    const form = createForm({
      initialValues: { a: '', b: '' },
      onSubmit: vi.fn(),
      plugins: [
        createSchemaPlugin({
          validator: {
            validate: (v) =>
              v.a ? { success: true } : { success: false, errors: { a: 'A required', b: 'B' } },
          },
        }),
      ],
    })
    const schema = form.getPlugin<any>('schema')
    expect(await schema.validateField('a')).toBe(false)
    // only the validated field gets an error
    expect(form.getErrors()).toEqual({ a: 'A required' })
  })

  it('root-level errors map to "root" and success:false without errors still blocks', async () => {
    const onSubmit = vi.fn()
    const form = createForm({
      initialValues: { a: 'x', b: 'y' },
      onSubmit,
      plugins: [
        createSchemaPlugin({
          validator: zodAdapter(
            z.object({ a: z.string(), b: z.string() }).refine((v) => v.a === v.b, 'Must match')
          ),
        }),
      ],
    })
    await form.submit()
    expect(form.getError('root')).toBe('Must match')

    const form2 = createForm({
      initialValues: {},
      onSubmit,
      plugins: [createSchemaPlugin({ validator: { validate: () => ({ success: false }) } })],
    })
    await form2.submit()
    expect(form2.getError('root')).toBe('Validation failed')
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it('a throwing schema is reported, not an unhandled rejection; uninstall removes it', async () => {
    const onError = vi.fn()
    const onSubmit = vi.fn()
    const form = createForm({
      initialValues: { a: '' },
      onSubmit,
      plugins: [
        createSchemaPlugin({
          validator: {
            validate: () => {
              throw new Error('schema exploded')
            },
          },
        }),
      ],
    })
    form.on('error', onError)
    form.register('a').onBlur(undefined)
    await sleep(1)
    expect(onError).toHaveBeenCalledWith(expect.objectContaining({ context: 'schema' }))
    await form.submit()
    expect(onSubmit).not.toHaveBeenCalled()

    form.unregisterPlugin('schema')
    await form.submit()
    expect(onSubmit).toHaveBeenCalledTimes(1)
  })
})
