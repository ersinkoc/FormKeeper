/**
 * Autosave Plugin
 * Automatically saves form values with configurable debounce
 */

import { debounce } from '../../utils'
import type { Plugin, FieldValues, FormEvent, Unsubscribe } from '../../types'
import type { Kernel } from '../../kernel/kernel'
import type { StateManagerAPI } from '../core/state-manager'

/**
 * Autosave options
 */
export interface AutosaveOptions<TValues extends FieldValues> {
  /** Callback to save form values */
  onSave: (values: TValues) => void | Promise<void>

  /** Debounce delay in milliseconds (default: 1000) */
  debounceMs?: number

  /** Only autosave when form is valid (default: false) */
  onlyWhenValid?: boolean

  /** Custom condition to determine if save should happen */
  shouldSave?: (values: TValues) => boolean
}

/**
 * Autosave plugin API
 */
export interface AutosaveAPI {
  /** Manually trigger save */
  save(): Promise<void>

  /** Enable autosave */
  enable(): void

  /** Disable autosave */
  disable(): void

  /** Check if autosave is enabled */
  isEnabled(): boolean

  /** Get last save timestamp */
  getLastSaveTime(): number | null

  /** Check if currently saving */
  isSaving(): boolean
}

/**
 * Create autosave plugin
 * @param options - Autosave options
 * @returns Autosave plugin
 */
export function createAutosavePlugin<TValues extends FieldValues>(
  options: AutosaveOptions<TValues>
): Plugin<TValues> {
  let kernel: Kernel<TValues> | null = null
  let stateManager: StateManagerAPI<TValues> | null = null
  let enabled = true
  let saving = false
  // A change arrived while a save was in flight: save again afterwards
  let pendingSave = false
  // The save currently in flight (settles when it is done, never rejects)
  let inFlight: Promise<void> | null = null
  let lastSaveTime: number | null = null
  let unsubscribeChange: Unsubscribe | null = null

  const debounceMs = options.debounceMs ?? 1000

  // Debounced save function
  // Nobody awaits a debounced save: report a throwing `shouldSave` (or other
  // failure before the save) instead of leaving an unhandled rejection
  const debouncedSave = debounce(async () => {
    try {
      await performSave()
    } catch (error) {
      kernel?.emitError(error, 'autosave')
    }
  }, debounceMs)

  async function performSave(): Promise<void> {
    if (!enabled || !stateManager || !kernel) return
    if (saving) {
      pendingSave = true
      return
    }

    const values = stateManager.getValues()

    // Check if form is valid (if required)
    if (options.onlyWhenValid) {
      const validationEngine = kernel.getPlugin<any>('validation-engine')
      if (validationEngine && !validationEngine.isValid()) {
        return
      }
    }

    // Check custom condition
    if (options.shouldSave && !options.shouldSave(values)) {
      return
    }

    const k = kernel
    let finishSave!: () => void
    const thisSave = new Promise<void>((resolve) => (finishSave = resolve))
    inFlight = thisSave
    try {
      saving = true
      pendingSave = false

      k.emit({ type: 'autosave', status: 'start', timestamp: Date.now() })

      await options.onSave(values)

      lastSaveTime = Date.now()

      k.emit({ type: 'autosave', status: 'success', timestamp: Date.now() })
    } catch (error) {
      const err = error instanceof Error ? error : new Error(String(error))
      k.emit({ type: 'autosave', status: 'error', error: err, timestamp: Date.now() })
      // A failed save is a real error
      k.emitError(err, 'autosave')
    } finally {
      saving = false
      if (inFlight === thisSave) inFlight = null
      finishSave()
    }

    if (pendingSave && enabled && kernel) {
      pendingSave = false
      debouncedSave()
    }
  }

  function handleChange(event: FormEvent<TValues>): void {
    if (event.type === 'change' && enabled) {
      debouncedSave()
    }
  }

  const api: AutosaveAPI = {
    async save(): Promise<void> {
      // Cancel any pending debounced save
      debouncedSave.cancel()
      // A save in flight holds older values: wait for it, then save the current ones
      while (inFlight) {
        await inFlight
        debouncedSave.cancel()
      }
      await performSave()
    },

    enable(): void {
      enabled = true
    },

    disable(): void {
      enabled = false
      // Cancel any pending saves
      debouncedSave.cancel()
    },

    isEnabled(): boolean {
      return enabled
    },

    getLastSaveTime(): number | null {
      return lastSaveTime
    },

    isSaving(): boolean {
      return saving
    },
  }

  return {
    name: 'autosave',
    version: '1.0.0',
    type: 'optional',

    install(k: Kernel<TValues>) {
      kernel = k
      stateManager = kernel.getPlugin<StateManagerAPI<TValues>>('state-manager') ?? null

      // Listen to change events
      unsubscribeChange = kernel.on('change', handleChange as any)
    },

    uninstall() {
      // Unsubscribe from events
      unsubscribeChange?.()
      unsubscribeChange = null

      // Cancel any pending saves
      debouncedSave.cancel()

      kernel = null
      stateManager = null
      enabled = false
      saving = false
      inFlight = null
      pendingSave = false
      lastSaveTime = null
    },

    api: api as any,
  }
}
