/**
 * Shared helpers of the real-browser suite (see vitest.config.browser.mts for
 * the IME and clipboard commands).
 */
import { StrictMode, type ReactNode } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { flushSync } from 'react-dom'
import { commands } from 'vitest/browser'

export type ImeStep = { type: 'compose'; text: string } | { type: 'commit'; text: string }

declare module 'vitest/browser' {
  interface BrowserCommands {
    ime(steps: ImeStep[]): Promise<void>
    grantClipboard(): Promise<void>
  }
}

export { commands }

const roots = new Set<{ root: Root; container: HTMLElement }>()

/** Renders `node` in StrictMode into a fresh container. */
export function mount(node: ReactNode): { container: HTMLElement; unmount(): void } {
  const container = document.createElement('div')
  document.body.append(container)
  const root = createRoot(container)
  const entry = { root, container }
  roots.add(entry)
  flushSync(() => root.render(<StrictMode>{node}</StrictMode>))
  return {
    container,
    unmount() {
      if (!roots.delete(entry)) return
      root.unmount()
      container.remove()
    },
  }
}

export function cleanup(): void {
  for (const { root, container } of [...roots]) {
    root.unmount()
    container.remove()
  }
  roots.clear()
  document.body.replaceChildren()
}

export const sleep = (ms: number): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, ms))

export const frames = (count = 2): Promise<void> =>
  new Promise((resolve) => {
    const step = (left: number) =>
      left === 0 ? resolve() : requestAnimationFrame(() => step(left - 1))
    step(count)
  })

/** The element matching `selector` in `container` (throws when missing). */
export function $<T extends Element = HTMLInputElement>(
  container: ParentNode,
  selector: string
): T {
  const element = container.querySelector<T>(selector)
  if (!element) throw new Error(`Nothing matches ${selector}`)
  return element
}

/** Sets an input's value the way the browser's autofill does: past React's value tracker, no events. */
export function setNativeValue(input: HTMLInputElement, value: string): void {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, value)
}
