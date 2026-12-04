/**
 * Persist Plugin
 * Saves and restores form values from localStorage or sessionStorage
 */

import type { Plugin, FieldValues, DeepPartial } from '../../types'
import type { Kernel } from '../../kernel/kernel'
import type { StateManagerAPI } from '../core/state-manager'

/**
 * Storage type
 */
export type StorageType = 'local' | 'session'

/**
 * Persist options
 */
export interface PersistOptions<TValues extends FieldValues> {
  /** Storage key */
  key: string

  /** Storage type (default: 'local') */
  storage?: StorageType

  /** Fields to exclude from persistence */
  exclude?: string[]

  /** Fields to include (if specified, only these fields are persisted) */
  include?: string[]

  /** Custom serializer */
  serialize?: (values: TValues) => string

  /** Custom deserializer */
  deserialize?: (data: string) => DeepPartial<TValues>

  /** Debounce delay for saving in milliseconds (default: 300) */
  debounceMs?: number

  /** Merge strategy when loading persisted data */
  merge?: 'replace' | 'merge'
}

/**
 * Persist plugin API
 */
export interface PersistAPI {
  /** Manually save current values */
  save(): void

  /** Manually load persisted values */
  load(): void

  /** Clear persisted data */
  clear(): void

  /** Check if data exists in storage */
  hasPersistedData(): boolean

  /** Get raw persisted data */
  getPersistedData(): string | null
}

/**
 * Create persist plugin
 * @param options - Persist options
 * @returns Persist plugin
 */
export function createPersistPlugin<TValues extends FieldValues>(
  options: PersistOptions<TValues>
): Plugin<TValues> {
  let kernel: Kernel<TValues> | null = null
  let stateManager: StateManagerAPI<TValues> | null = null
  let saveTimeout: ReturnType<typeof setTimeout> | null = null

  const storageType = options.storage ?? 'local'
  const debounceMs = options.debounceMs ?? 300
  const mergeStrategy = options.merge ?? 'merge'

  let unsubscribeChange: (() => void) | null = null

  /** Storage/serializer failures go to the form's `error` event */
  function report(error: unknown, context: string): void {
    if (kernel) kernel.emitError(error, `persist:${context}`)
    else console.error(`[FormKeeper] persist:${context}:`, error)
  }

  /**
   * Web Storage, or null where it does not exist (SSR, workers) or is
   * blocked (accessing it can throw a SecurityError). Without storage the
   * plugin is a silent no-op.
   */
  function getStorage(): Storage | null {
    try {
      if (typeof window === 'undefined') return null
      const storage = storageType === 'local' ? window.localStorage : window.sessionStorage
      return storage ?? null
    } catch {
      return null
    }
  }

  function filterValues(values: TValues): Partial<TValues> {
    const filtered: any = {}

    for (const [key, value] of Object.entries(values)) {
      // Skip if in exclude list
      if (options.exclude?.includes(key)) {
        continue
      }

      // Skip if include list is specified and key not in it
      if (options.include && !options.include.includes(key)) {
        continue
      }

      filtered[key] = value
    }

    return filtered
  }

  function serialize(values: TValues): string {
    if (options.serialize) {
      return options.serialize(values)
    }

    const filtered = filterValues(values)
    return JSON.stringify(filtered)
  }

  function deserialize(data: string): DeepPartial<TValues> {
    if (options.deserialize) {
      return options.deserialize(data)
    }

    try {
      return JSON.parse(data) as DeepPartial<TValues>
    } catch (error) {
      report(error, 'parse')
      return {} as DeepPartial<TValues>
    }
  }

  function saveToStorage(): void {
    if (!stateManager) return

    try {
      const storage = getStorage()
      if (!storage) return
      const values = stateManager.getValues()
      const serialized = serialize(values)
      storage.setItem(options.key, serialized)
    } catch (error) {
      report(error, 'save')
    }
  }

  function loadFromStorage(): void {
    if (!stateManager || !kernel) return

    try {
      const data = getStorage()?.getItem(options.key)
      if (!data) return

      const values = deserialize(data)
      if (values === null || typeof values !== 'object' || Array.isArray(values)) return

      if (mergeStrategy === 'replace') {
        // Persisted top-level values replace the current ones wholesale
        for (const key of Object.keys(values)) {
          if (key === '__proto__') continue
          const value = (values as any)[key]
          if (value !== undefined) stateManager.setValue(key, value)
        }
      } else {
        // Deep-merge into the current values (unsafe keys are skipped)
        stateManager.setValues(values)
      }
    } catch (error) {
      report(error, 'load')
    }
  }

  function debouncedSave(): void {
    // No storage (SSR): do not keep a timer alive for nothing
    if (!getStorage()) return

    if (saveTimeout) {
      clearTimeout(saveTimeout)
    }

    saveTimeout = setTimeout(() => {
      saveToStorage()
      saveTimeout = null
    }, debounceMs)
  }

  const api: PersistAPI = {
    save(): void {
      if (saveTimeout) {
        clearTimeout(saveTimeout)
        saveTimeout = null
      }
      saveToStorage()
    },

    load(): void {
      loadFromStorage()
    },

    clear(): void {
      try {
        getStorage()?.removeItem(options.key)
      } catch (error) {
        report(error, 'clear')
      }
    },

    hasPersistedData(): boolean {
      try {
        return (getStorage()?.getItem(options.key) ?? null) !== null
      } catch {
        return false
      }
    },

    getPersistedData(): string | null {
      try {
        return getStorage()?.getItem(options.key) ?? null
      } catch (error) {
        report(error, 'get')
        return null
      }
    },
  }

  return {
    name: 'persist',
    version: '1.0.0',
    type: 'optional',

    install(k: Kernel<TValues>) {
      kernel = k
      stateManager = kernel.getPlugin<StateManagerAPI<TValues>>('state-manager') ?? null

      // Load persisted data on install
      loadFromStorage()

      // Save on value changes
      unsubscribeChange = kernel.on('change', () => {
        debouncedSave()
      })

      // Save immediately before page unload
      if (typeof window !== 'undefined') {
        window.addEventListener('beforeunload', saveToStorage)
      }
    },

    uninstall() {
      // Clear any pending save
      if (saveTimeout) {
        clearTimeout(saveTimeout)
        saveTimeout = null
      }

      unsubscribeChange?.()
      unsubscribeChange = null

      // Remove event listener
      if (typeof window !== 'undefined') {
        window.removeEventListener('beforeunload', saveToStorage)
      }

      kernel = null
      stateManager = null
    },

    api: api as any,
  }
}
