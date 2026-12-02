/**
 * Field arrays rendered by React 18 in StrictMode, reordered in the real DOM:
 * typed values, errors and focus follow their rows through swap/move/remove,
 * and new rows get focus. Also the form's own StrictMode lifecycle.
 * Run with `npm run test:browser`.
 */
import { useState } from 'react'
import { flushSync } from 'react-dom'
import { afterEach, describe, expect, test } from 'vitest'
import { userEvent } from 'vitest/browser'
import {
  FormProvider,
  useField,
  useFieldArray,
  useForm,
  type UseFormOptions,
} from '../../src/adapters/react'
import type { FieldArrayReturn } from '../../src/types'
import { $, cleanup, mount, sleep } from './harness'

afterEach(cleanup)

interface Values {
  items: Array<{ name: string }>
}

function Row({ index }: { index: number }) {
  const { register, error } = useField(`items.${index}.name`, { required: 'Name is required' })
  return (
    <li>
      <input {...register()} className="name" />
      <output className="error">{error ?? ''}</output>
    </li>
  )
}

let array: FieldArrayReturn | null = null
let latest: ReturnType<typeof useForm<Values>> | null = null

function Rows() {
  const fieldArray = useFieldArray('items')
  array = fieldArray
  return (
    <ul>
      {fieldArray.fields.map((field, index) => (
        <Row key={field.id} index={index} />
      ))}
    </ul>
  )
}

function ArrayForm({ options = {} }: { options?: Partial<UseFormOptions<Values>> }) {
  const form = useForm<Values>({
    initialValues: { items: [{ name: '' }, { name: '' }, { name: '' }] },
    onSubmit: () => {},
    ...options,
  })
  latest = form
  return (
    <FormProvider form={form}>
      <form onSubmit={(event) => void form.handleSubmit(event)}>
        <Rows />
      </form>
    </FormProvider>
  )
}

const inputs = (container: HTMLElement) => [
  ...container.querySelectorAll<HTMLInputElement>('input.name'),
]
const shown = (container: HTMLElement) =>
  [...container.querySelectorAll('li')].map((li) => [
    li.querySelector('input')!.value,
    li.querySelector('output')!.textContent,
  ])

describe('field arrays in the DOM', () => {
  test('typed values, errors and the focused input follow swap, move and remove', async () => {
    const { container } = mount(<ArrayForm />)
    const [first, , third] = inputs(container)
    await userEvent.click(first!)
    await userEvent.keyboard('ann')
    await userEvent.click(third!)
    await userEvent.keyboard('cid')
    await latest!.validate()
    await sleep(0)
    expect(shown(container)).toEqual([
      ['ann', ''],
      ['', 'Name is required'],
      ['cid', ''],
    ])

    // The focused DOM node moves with its row and keeps the focus.
    flushSync(() => array!.swap(0, 2))
    expect(inputs(container)[0]).toBe(third)
    expect(document.activeElement).toBe(third)
    expect(shown(container)).toEqual([
      ['cid', ''],
      ['', 'Name is required'],
      ['ann', ''],
    ])
    // Typing continues in the moved input and updates the right item.
    await userEvent.keyboard('y')
    expect(latest!.getValues().items).toEqual([{ name: 'cidy' }, { name: '' }, { name: 'ann' }])

    flushSync(() => array!.move(1, 0))
    expect(shown(container)).toEqual([
      ['', 'Name is required'],
      ['cidy', ''],
      ['ann', ''],
    ])
    expect(document.activeElement).toBe(third)

    flushSync(() => array!.remove(0))
    expect(shown(container)).toEqual([
      ['cidy', ''],
      ['ann', ''],
    ])
    expect(latest!.isValid()).toBe(true)
    await latest!.handleSubmit()
    expect(latest!.isSubmitSuccessful()).toBe(true)
  })

  test('a new row is focused; submitting focuses the first empty row on screen', async () => {
    const { container } = mount(<ArrayForm options={{ shouldFocusError: true }} />)
    for (const [index, input] of inputs(container).entries()) {
      await userEvent.click(input)
      await userEvent.keyboard(`n${index}`)
    }
    flushSync(() => array!.append({ name: '' }, { shouldFocus: true }))
    await expect.poll(() => document.activeElement).toBe(inputs(container)[3])
    await userEvent.keyboard('n3')
    expect(latest!.getValues().items.map((item) => item.name)).toEqual(['n0', 'n1', 'n2', 'n3'])

    // An empty row inserted at the top, another one at the end
    flushSync(() => array!.prepend({ name: '' }))
    flushSync(() => array!.append({ name: '' }))
    ;(document.activeElement as HTMLElement).blur()
    await latest!.handleSubmit()
    expect(document.activeElement).toBe(inputs(container)[0])
    expect(shown(container).map(([, error]) => error)).toEqual([
      'Name is required',
      '',
      '',
      '',
      '',
      'Name is required',
    ])
  })
  test('with shouldUnregister, reordered rows keep their elements for focusing errors', async () => {
    const { container } = mount(
      <ArrayForm options={{ shouldUnregister: true, shouldFocusError: true }} />
    )
    const [, second, third] = inputs(container)
    await userEvent.click(second!)
    await userEvent.keyboard('b')
    await userEvent.click(third!)
    await userEvent.keyboard('c')
    // The empty first row moves to the end; the rows trade their field names.
    flushSync(() => array!.swap(0, 2))
    await sleep(0)
    ;(document.activeElement as HTMLElement).blur()
    await latest!.handleSubmit()
    expect(latest!.getValues().items).toEqual([{ name: 'c' }, { name: 'b' }, { name: '' }])
    expect(document.activeElement).toBe(inputs(container)[2])
  })
})

describe('StrictMode lifecycle', () => {
  test('the simulated unmount neither destroys the form nor loses field registrations', async () => {
    const submitted: unknown[] = []
    let toggle: (show: boolean) => void = () => {}
    function Optional() {
      const [visible, setVisible] = useState(true)
      toggle = setVisible
      const { register } = useField('nick', { required: 'Nick is required' })
      return visible ? <input {...register()} id="nick" /> : null
    }
    function Form() {
      const form = useForm<{ nick: string }>({
        initialValues: { nick: '' },
        shouldUnregister: true,
        onSubmit: (values) => void submitted.push(values),
      })
      return (
        <FormProvider form={form}>
          <form onSubmit={(event) => void form.handleSubmit(event)}>
            <Optional />
            <button type="submit">Send</button>
          </form>
        </FormProvider>
      )
    }
    const { container } = mount(<Form />)
    await sleep(0)
    // Everything still works after StrictMode re-ran the effects.
    await userEvent.click($(container, 'button'))
    await expect.poll(() => container.textContent).toBe('Send')
    await userEvent.click($(container, '#nick'))
    await userEvent.keyboard('neo{Enter}')
    await expect.poll(() => submitted).toEqual([{ nick: 'neo' }])
    flushSync(() => toggle(false))
    expect(container.querySelector('#nick')).toBeNull()
  })

  test('with shouldUnregister, the field keeps its element after the simulated unmount', async () => {
    let instance: ReturnType<typeof useForm<{ code: string }>> | null = null
    function Code() {
      const { register } = useField('code', { required: 'Code is required' })
      return <input {...register()} id="code" />
    }
    function Form() {
      const form = useForm<{ code: string }>({
        initialValues: { code: '' },
        shouldUnregister: true,
        shouldFocusError: true,
        onSubmit: () => {},
      })
      instance = form
      return (
        <FormProvider form={form}>
          <Code />
        </FormProvider>
      )
    }
    const { container } = mount(<Form />)
    await sleep(0)
    instance!.setFocus('code')
    expect(document.activeElement).toBe($(container, '#code'))
    ;(document.activeElement as HTMLElement).blur()
    await instance!.handleSubmit()
    expect(instance!.getError('code')).toBe('Code is required')
    expect(document.activeElement).toBe($(container, '#code'))
  })
})
