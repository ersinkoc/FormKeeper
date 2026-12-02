// Node 25+ ships its own Web Storage globals. They shadow jsdom's (and read as
// undefined without --localstorage-file), so give the tests jsdom's storages.
const dom = (globalThis as { jsdom?: { window: Record<string, unknown> } }).jsdom?.window
for (const name of ['localStorage', 'sessionStorage'] as const) {
  if (dom && globalThis[name] !== dom[name]) {
    Object.defineProperty(globalThis, name, {
      value: dom[name],
      configurable: true,
      writable: true,
    })
  }
}
