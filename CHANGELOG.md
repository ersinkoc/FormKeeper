# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Fixed
- Errors from event listeners (`form.on(...)`, `watch()` callbacks) and plugin notification hooks (`afterReset`, `afterSubmit`, `onValueChange`, ...) were only logged with `console.error`, bypassing the form's `error` event, and an `async` listener or hook that rejected caused an unhandled promise rejection (which crashes Node by default). Both are now reported through the `error` event (contexts `event:<type>` and `plugin:<name>:<hook>`); an error thrown by an `error` listener itself is logged with a `[FormKeeper]` prefix. Errors from plugin `uninstall()` during `destroy()` also go to the `error` event now.
- An `async` `onError` option that rejected caused an unhandled promise rejection; it is now reported through the `error` event (context `submit`), like a synchronous throw.
- Persist plugin: storage and `serialize`/`deserialize` failures were only logged with `console.error`; they now go to the form's `error` event (contexts `persist:save`, `persist:load`, ...).

## [1.3.4] - 2026-12-04

### Fixed
- Schema plugin (`zodAdapter`, `yupAdapter`, `joiAdapter`, custom validators): a field named like an `Object.prototype` member (`constructor`, `toString`, `valueOf`, ...) lost its schema error (only a generic `root` error remained when it was the only one), its error was never cleared by a later `validate()`, and validating such a field reported it invalid whenever another field had an error. Error lookups now use own keys only.
- Autosave: a `shouldSave` callback that threw during a debounced autosave caused an unhandled promise rejection (which crashes Node by default) instead of being reported. It is now reported through the form's `error` event (context `autosave`), like a failed `onSave`.

## [1.3.3] - 2026-12-04

### Fixed
- Autosave: `save()` called while an earlier save was still running resolved at once without saving; the newer values were only saved later by the debounced autosave, which `destroy()` / unregistering the plugin cancels. So `await autosave.save()` before leaving a page could lose the latest changes. `save()` now waits for the running save and then saves the current values.

## [1.3.2] - 2026-12-03

### Fixed
- `destroy()` while a submit was waiting for an async validator let the submit go on: the destroyed validation engine reported the pending fields as valid, so `onSubmit` was called with values that never passed validation. A `destroy()` now cancels a submit that has not reached `onSubmit` yet (no `onSubmit` / `onError` call).
- Calling `validate()` again while an earlier `validate()` waited for an async form-level validator (`validate` option, `addFormValidator()`, the schema plugin) let the older run publish its errors last: errors about the earlier values replaced the newer run's result. An older `validate()` now publishes nothing and resolves with the newer run's verdict, like field validations already did.
- Wizard: `next()` / `goToStep()` moved the wizard even when another navigation happened while the current step was validating. A double click on "Next" advanced two steps and skipped the second step's validation, and a `next()` finishing after `reset()` or `back()` moved away from the step shown (and marked it completed). Such a `next()` / `goToStep()` now resolves `false` and leaves the wizard where it is.
- Schema plugin: a field (`validateOnBlur` / `validateOnChange`, `validateField()`) or `validate()` schema validation still running at `reset()` / `resetField()` published its errors for the discarded values afterwards. It now publishes nothing (`validate()` resolves `false`).

## [1.3.1] - 2026-12-02

### Documentation
- README Quick Start examples now compile under `strict` TypeScript and are run by the test suite (`tests/readme`): the React example rendered a `PasswordField` it never defined (added), and the Vanilla JS example called `addEventListener` on `document.querySelector()` results that may be `null` (now `querySelector<HTMLInputElement>('#email')!` and `querySelector('form')!`).

## [1.3.0] - 2026-12-02

### Fixed
- IME composition (Japanese, Chinese, Korean input, ...) was validated on every keystroke of the text being composed: in `onChange` / `all` mode (and `onTouched` after a blur), validators ran for intermediate text such as `k`, `か`, `かn` and showed errors for it. A change event from a composition in progress (`isComposing`) now only updates the value; the committed text is validated once, as a regular change, when the composition ends. `FieldRegistryAPI.isComposing(name)` tells whether a field is being composed.
- `shouldFocusError` and the focus manager's `focusOnError` / `focusFirstError()` focused the invalid field that was registered (or reported) first, not the first one on the page: a field shown above the others after mount (a conditional field) was skipped in favour of a field below it. They now focus the invalid field whose element comes first in the document, and also find it when the first reported error has no element.
- React: with `shouldUnregister: true`, StrictMode's simulated unmount unregistered every `useField` / `Controller` field right after mount, and React 18 does not attach the element ref again, so `setFocus()` and focusing the first error did nothing for those fields until they re-rendered. The unregistration now waits for the end of the commit and is skipped when the field is registered again (StrictMode, or field array rows trading names); fields that really unmount are still unregistered.

### Added
- Real-browser test suite (`npm run test:browser`, `vitest.config.browser.mts`, `tests/browser`; Vitest browser mode with Playwright's Chromium, React 18 StrictMode): trusted typing, IME composition through the Chrome DevTools Protocol, clipboard paste cut to `maxlength`, autofill-like value changes, the browser's focus/blur order and touched state, submitting with Enter and with the button (once while a submit runs), focusing and scrolling to the first error, async validators racing under real timers, and field arrays reordered in the DOM with values, errors and focus following their rows. It runs in the `Browser tests` workflow, not in `npm run check`; locally `PW_CHANNEL=chrome npm run test:browser` uses an installed Chrome.

## [1.2.2] - 2026-12-02

### Fixed
- `reset()` while a submit was still validating did not stop it: the reset values were validated and submitted (`onSubmit` received the defaults). A form `reset()` now cancels a submit that has not reached `onSubmit` yet (no `onSubmit` / `onError` call, no `submit-success` / `submit-error` event). `resetField()` and a `reset()` inside `onSubmit` do not cancel.
- `reset()` while `validate()` was waiting for an async validator let it publish errors for the discarded values afterwards. Such a `validate()` now resolves `false` and sets no errors.
- `reset({ keepErrors: true })` and `resetField(name, { keepErrors: true })` did not cancel validations still running for the discarded values, so their errors appeared after the reset. They are now cancelled; errors set before the reset are still kept.
- When a plugin transformed values in `beforeValidate` (e.g. trimming), `onSubmit` and `beforeSubmit` received the untransformed values, which were never validated. They now receive the values that were validated. The form values themselves are unchanged.

### Added
- `ValidationEngineAPI.validateWithValues()`: like `validate()`, and also returns the values that were validated.

## [1.2.1] - 2026-12-02

### Fixed
- `submit()` could call `onSubmit` with values that failed validation: when a field was edited while its async validator was still running (e.g. `mode: 'onChange'`), the older run took the newer run's verdict, but `onSubmit` received the values from before the edit. Values that change during submit validation are now validated again and the edited values are submitted; if they keep changing (more than 5 passes), the submit fails instead of sending unvalidated values.
- Setting an object or array (`setValue('user', {...})`, and every field array operation: `append`, `remove`, `move`, ...) stored a single `true`/`false` as its dirty state, so `isDirty('user.name')`, `useField('items.0.name').dirty` and `getDirty()` reported every field inside as clean. Dirty state is now kept per field, in the nested shape `DirtyFields` declares (`{ user: { name: true, email: false } }`); a removed array item or an added empty object still marks the parent dirty.

## [1.2.0] - 2026-12-02

### Changed
- `@types/react` is declared as an optional peer dependency (like `react`): the
  types of `@oxog/formkeeper/react` import React's types, which React 19 no longer
  bundles.
- Exported functions and classes keep their names in the minified build
  (`Kernel.name === 'Kernel'`, `useField.name === 'useField'`); 1.1.2 renamed them
  to single letters.
- The top-level `types` field now points to `./dist/index.d.cts`, matching `main`
  (`./dist/index.cjs`); `exports` already gave each format its own types.
- The `/plugins`, `/react`, `/vue` and `/svelte` subpaths now have types under
  TypeScript's `moduleResolution: "node"` too (`typesVersions`).
- `"sideEffects": false` is declared, so bundlers can drop unused exports.
- `engines.node` is `>=18` (was `>=18.0.0`, same range).

### Internal
- Tooling: adopted oxog-standard (managed CI and Trusted Publishing release
  workflow, ESLint 10 flat config with typescript-eslint recommended-type-checked
  and the React hooks rules, packed-archive checks with publint and Are The Types
  Wrong). The no-unsafe-* rules are off for `src`, following the existing policy
  of `any`-typed form values; redundant type assertions were removed (the emitted
  declarations are unchanged).

## [1.1.2] - 2026-12-01

### Fixed
- `require('@oxog/formkeeper/svelte')` failed with `ERR_REQUIRE_ESM` on Node versions without `require(esm)` (Node 18, Node 20 before 20.19): the adapter imported `readable` from `svelte/store` at runtime, and Svelte ships ESM only. The stores now implement the Svelte store contract themselves (same behaviour: lazy start on the first subscriber, stop after the last, objects always notify), so the adapter no longer loads `svelte` at runtime. Types still come from `svelte/store`.

## [1.1.1] - 2026-12-01

### Fixed
- `handleSubmit` was typed `(e?: Event)`, so the README pattern `<form onSubmit={form.handleSubmit}>` failed to compile under strict TypeScript. It now accepts anything with an optional `preventDefault()` (DOM `Event`, React `FormEvent`; new exported type `SubmitEventLike`).
- React: wizard step changes (`next()`, `back()`, `goToStep()`, `reset()`) did not re-render the component that calls `useForm`, so the UI stayed on the old step. `useForm` now re-renders on `step-change`.
- `useField(name, { defaultValue })` ignored `defaultValue`, and `Controller`'s `defaultValue` was only displayed: neither was in the form values, so it was not submitted. When the field has no value, the default is now written to the form values and defaults on mount (not dirty; `reset()` restores it).
- `required` accepted `false`, so an unchecked required checkbox passed validation. `false` now counts as missing (`0` is still a value).
- `DevToolsPlugin({ enabled: false })` still exposed `window.__FORMKEEPER_DEVTOOLS__` and recorded snapshots. Disabled devtools now record nothing and set the window global only once `setEnabled(true)` is called (`setEnabled(false)` removes it).
- `WizardStep.optional` had no effect. Leaving an optional step with `next()` / `goToStep()` no longer runs its field or custom validation (`submit()` still validates every registered field).
- Clearing a `type="number"` input made `register()` return `value: NaN`, which React warns about when spread onto the input. The registration value is now `''` in that case (the form value stays `NaN`).
- README: the API Reference and Getting Started links pointed to pages that do not exist.

## [1.1.0] - 2026-11-30

### Fixed
- `register()` handlers now drive the form: `onChange` stores the value in the form state (it only updated a private copy, so `getValues()`, `useField().value` and submitted values never changed and `required` fields always failed), `onBlur` marks the field as touched, and `registration.value` reads the form value. The README vanilla and React examples work as written.
- Prototype pollution: `setValue`, `setError`, `setTouched`, `resetField`, `setValues`, `reset`, `initialValues` and persisted data ignore `__proto__` path segments/keys; path reads only follow own properties (`getValues('constructor')` no longer returns `Object`).
- Plugins passed in `options.plugins` were installed before the core plugins and silently did nothing (autosave, persist, schema, wizard, ...). They are now installed after the core plugins.
- Async validation races: a slower, older validation of a field can no longer overwrite a newer result (an aborted run used to clear the field error and resolve `true`), `isValidating()` stays true while the newest run is pending, and `reset()` / `unregister()` discard in-flight validations. Validators receive an `AbortSignal` as third argument.
- A throwing validator no longer causes an unhandled promise rejection; it becomes the field error and an `error` event.
- Clearing a nested error (`user.email`) left an empty `{ user: {} }` behind and kept `isValid()` false forever. Bracket and dot paths (`items[0].name` / `items.0.name`) now address the same error.
- `setValues()` and `reset(values)` deep-merge nested objects instead of dropping sibling fields; `isDirty('user')` reports dirty children.
- Field arrays stay aligned: the `fields` of a `useFieldArray()` handle always reflect the current list (they went stale after `remove`/`replace`), follow `reset()` and external `setValue()`, errors and touched flags move with their items, and registrations of removed items are dropped (they used to block submit with "required" errors for items that no longer exist). Out-of-range `swap`/`move`/`update` are ignored instead of creating holes; primitive items are exposed as `{ id, value }`; `shouldFocus` focuses the new item.
- `File`, `Blob`, `FileList`, `Map` and class instances in values are kept as-is (deep cloning turned them into `{}`), and replacing one with another marks the field dirty.
- State is updated copy-on-write, so snapshots never change after the fact and React/Vue/Svelte see every change.
- React: `useFormState` crashed with "Maximum update depth exceeded"; `useForm` was destroyed by StrictMode's simulated unmount; `formState` did not re-render on value changes; `useField` did not re-render for errors produced by `onBlur`/`onChange` validation; `useFieldArray` did not re-render after `remove`; `useWatch(name)` ignored nested changes and `useWatch()` ignored `reset()`; `useForm` called the `onSubmit`/`onError`/`validate` of the first render (stale closures); `Controller` did not emit blur (no `onBlur`-mode validation, no touched) and dropped its `ref`.
- Vue: refs never updated (values were mutated in place), errors from `setError`/`reset` and the submit count were not reflected, listeners leaked on unmount, and the form context was a global (shared across requests in SSR and across forms).
- Svelte: stores missed `setError`, `reset`, touched-on-submit and submit-count changes and never unsubscribed from the form.
- Schema plugin: schema errors did not block submit (validation ran fire-and-forget and core validation cleared the errors again). Adapters map nested/array paths correctly (`yupAdapter.validateField` failed for nested paths, `zodAdapter.validateField` ignored them), keep the first message per path, map form-wide errors to `root`, and report thrown schema errors instead of rejecting unhandled.
- Autosave lost changes made while a save was in flight.
- Persist plugin: no longer logs errors on the server / where storage is blocked, `merge: 'replace'` now differs from `'merge'`, and its listener is removed on uninstall.
- Focus manager removed neither its `document` `focusin` listener nor its mount timer; devtools, schema, persist and plugin hooks (`onValueChange`, `onStateChange`) kept their listeners after `unregisterPlugin()`.
- `window.__FORMKEEPER_DEVTOOLS__` was renamed to `window.e` by the minifier (property mangling), which the Vue adapter's global also used. Property mangling is removed.
- Wizard `goToStep()` ignored `allowBack: false` when going back.
- A plugin whose `install()` throws can be registered again; async `install()`/`uninstall()` rejections are reported as `error` events.
- `npm run typecheck` did not type-check the tests (they were excluded by the base tsconfig).

### Added
- Plugin hooks are implemented: `beforeRegister`, `afterRegister`, `beforeValidate`, `afterValidate`, `beforeSubmit` (return `false` to cancel), `afterSubmit`, `beforeReset`, `afterReset`, `onErrorChange` (previously only `onValueChange`/`onStateChange` ran).
- Documented options that were ignored now work: form-level `validate`, `mode: 'onTouched'`, `reValidateMode`, the `deps` rule, `setValue(..., { shouldValidate, shouldDirty })`, `reset(..., { keepErrors, keepSubmitCount })`.
- `state-change` event (with the full form state) after every change, and `addFormValidator()` on the validation engine for plugins.
- `autosave` (`start`/`success`/`error`) and `step-change` events; `remove()` without an index clears a field array.
- Vue: `FORM_CONTEXT_KEY`, `useField(name, rules, form?)`; Svelte: `createFormStore().form`.
- `exports` has per-format type declarations (`.d.ts` / `.d.cts`) and `./package.json`.

### Changed
- `reset()` now also clears errors and the submit count / success flag (use `keepErrors` / `keepSubmitCount` to keep them); `resetField()` clears that field's error and notifies watchers.
- The autosave and wizard plugins no longer emit `error` events for successful saves or step changes (listen to `autosave` / `step-change`); a failed autosave still emits `error`.
- `watch(callback)` receives `(values, prevValues)` (it received the new values twice); `watch(name, cb)` also fires for nested changes and on reset.
- Vue: the form context uses provide/inject instead of a global, so `provideForm()` / `injectForm()` must be called inside `setup()`. `useForm()` now makes its form available to `useField()` & co. in the same component and its children (the bundled Vue examples threw "useField must be used within a form context"), and `provideForm()` also accepts the object returned by `useForm()`. `useFieldArray()` returns `fields` as a ref.
- `setValue()` stores a copy of plain objects/arrays, and `getValues()` snapshots are not mutated by later changes.
- Built with code splitting: all entry points share one copy of the kernel (instances and `instanceof Kernel` checks work across `@oxog/formkeeper`, `/react`, `/vue`, `/svelte` and `/plugins`). The core is ~7.5KB min+gzip (it was ~4.6KB without these fixes).
- `npm test` runs once (`npm run test:watch` for watch mode); release checks run through `npm run prepublishOnly` (lint, typecheck incl. tests, coverage thresholds, build, packed-archive smoke tests).

### Deprecated
- `delayError` has never been implemented and has no effect.

---

## [1.0.2] - 2024-12-29

### Fixed
- Fixed validation errors not displaying on form submit - all fields are now marked as touched when validation fails
- Fixed `isSubmitting` state staying true after validation failure - state is now reset before emitting submit-error event
- Added `submit-error` event subscription in `useField` and `useForm` hooks for proper React state synchronization

### Changed
- Updated deploy-website workflow to build library before website
- Workflow now triggers on src/ changes as well as website/ changes

---

## [1.0.1] - 2024-12-29

### Fixed
- Fixed syntax highlighting in code blocks - code was only showing first line due to incorrect Prism.js integration
- Fixed website page centering - all pages now properly centered with responsive container

### Changed
- Improved SyntaxHighlighter component to use `Prism.highlight()` for proper multi-line code rendering
- Updated Tailwind container configuration with proper centering and responsive padding

---

## [1.0.0] - 2024-12-28

### Added

#### Core Features
- Zero-dependency headless form state manager
- Full TypeScript support with intelligent type inference
- Plugin architecture with micro-kernel design
- Event-driven architecture for form state management
- Comprehensive validation system (sync and async)
- Nested field support with dot notation
- Dynamic field arrays with full CRUD operations
- Multi-step form support via wizard plugin
- Auto-save functionality via auto-save plugin

#### Framework Adapters
- React adapter with hooks (`useForm`, `useField`, `useFieldArray`, `useWatch`)
- Vue adapter (placeholder for future implementation)
- Svelte adapter (placeholder for future implementation)

#### Core Plugins
- Field Registry Plugin - Field registration and lifecycle
- State Manager Plugin - Form state management
- Validation Engine Plugin - Field and form validation
- Array Fields Plugin - Dynamic array field management
- Submit Handler Plugin - Form submission handling

#### Validation Features
- Built-in validation rules (required, min, max, minLength, maxLength, pattern)
- Custom validation functions (sync and async)
- Field-level and form-level validation
- Multiple validation modes (onChange, onBlur, onSubmit)
- Cross-field validation support

#### Developer Experience
- Comprehensive TypeScript types and interfaces
- Full JSDoc documentation
- Zero runtime dependencies
- Tree-shakeable exports
- Bundle size < 5KB (minified + gzipped)

#### Documentation
- Complete API reference documentation
- Real-world usage examples
- Interactive documentation website
- Live code playground with Monaco Editor
- Dark and light themes for documentation site

#### Testing
- Comprehensive test suite with Vitest
- 100% code coverage goal
- Unit tests for all core functionality
- React adapter tests with @testing-library/react

#### Build & Deployment
- Modern build setup with tsup
- Multiple output formats (ESM, CJS, TypeScript declarations)
- GitHub Actions workflow for documentation deployment
- Custom domain support (formkeeper.oxog.dev)

### Project Structure
- Clean, modular codebase architecture
- Separation of concerns (kernel, plugins, adapters, utils)
- Well-organized test structure
- Professional documentation website

### Documentation Website
- React + Vite + TypeScript setup
- shadcn/ui components with Radix UI primitives
- Tailwind CSS for styling
- Monaco Editor for live playground
- Responsive design for all devices
- SEO-friendly with proper meta tags

## [Unreleased]

### Planned Features
- Vue 3 adapter implementation
- Svelte adapter implementation
- Additional validation plugins
- Form persistence plugin
- Analytics plugin for form tracking
- Field dependency system
- Conditional field rendering helpers
- File upload field support
- Rich text editor integration examples

---

## Release Notes

### v1.0.0 - Initial Release

This is the first stable release of FormKeeper, a zero-dependency headless form state manager built with TypeScript. The library provides a flexible, type-safe solution for managing form state in modern web applications.

**Key Highlights:**
- 🔌 Zero runtime dependencies
- 📦 < 5KB minified + gzipped
- 🎯 100% TypeScript with full type inference
- ⚡ Fast and efficient state management
- 🔧 Extensible plugin architecture
- ⚛️ Framework adapters for React (Vue and Svelte coming soon)
- 📖 Comprehensive documentation and examples
- 🎮 Interactive playground for experimentation

For more information, visit: https://formkeeper.oxog.dev

---

## Version History

- **1.0.2** (2024-12-29) - Fix validation display and isSubmitting state issues
- **1.0.1** (2024-12-29) - Bug fixes for website syntax highlighting and page centering
- **1.0.0** (2024-12-28) - Initial stable release

---

**Note**: This changelog follows [Keep a Changelog](https://keepachangelog.com/) format and [Semantic Versioning](https://semver.org/).
