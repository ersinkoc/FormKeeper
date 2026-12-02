import { defineConfig } from 'vitest/config'
import { playwright } from '@vitest/browser-playwright'
import type { BrowserCommandContext } from 'vitest/node'

// Real-browser tests (Chromium through Playwright): what jsdom cannot show, such
// as trusted typing, pasting and IME composition (Chrome DevTools Protocol), the
// browser's focus/blur order, implicit submission with Enter, real timers racing
// async validators, field arrays reordered in the DOM, and focusing/scrolling to
// the first error in a laid-out page, all under React 18 StrictMode.
// Run with `npm run test:browser` (CI installs Playwright's Chromium). Locally an
// installed Chrome can be used instead of downloading one:
// `PW_CHANNEL=chrome npm run test:browser`.
const channel = process.env.PW_CHANNEL

export type ImeStep =
  /** Shows `text` as the composition in progress (compositionstart/update, input) */
  | { type: 'compose'; text: string }
  /** Commits `text` (ends the composition) */
  | { type: 'commit'; text: string }

export default defineConfig({
  test: {
    include: ['tests/browser/**/*.browser.{ts,tsx}'],
    testTimeout: 30000,
    browser: {
      enabled: true,
      headless: true,
      provider: playwright(channel ? { launchOptions: { channel } } : {}),
      viewport: { width: 800, height: 600 },
      screenshotFailures: false,
      commands: {
        /**
         * IME input into the focused element, as an input method editor sends it
         * (Chrome DevTools Protocol `Input.imeSetComposition` / `Input.insertText`).
         */
        async ime(context: BrowserCommandContext, steps: ImeStep[]) {
          const session = await context.page.context().newCDPSession(context.page)
          try {
            for (const step of steps) {
              if (step.type === 'compose') {
                await session.send('Input.imeSetComposition', {
                  text: step.text,
                  selectionStart: step.text.length,
                  selectionEnd: step.text.length,
                })
              } else {
                await session.send('Input.insertText', { text: step.text })
              }
            }
          } finally {
            await session.detach()
          }
        },
        /** Lets the page read and write the clipboard (paste tests). */
        async grantClipboard(context: BrowserCommandContext) {
          await context.page.context().grantPermissions(['clipboard-read', 'clipboard-write'], {
            origin: new URL(context.page.url()).origin,
          })
        },
      },
      instances: [{ browser: 'chromium' }],
    },
  },
})
