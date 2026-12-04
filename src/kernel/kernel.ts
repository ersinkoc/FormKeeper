/**
 * Kernel
 * Core form engine with plugin architecture
 */

import { EventBus } from './event-bus'
import { PluginRegistry } from './plugin-registry'
import type {
  FormOptions,
  FieldValues,
  Plugin,
  PluginInfo,
  EventType,
  FormEvent,
  EventHandler,
  Unsubscribe,
  PluginHooks,
} from '../types'

/**
 * Kernel class - core form engine
 */
export class Kernel<TValues extends FieldValues = FieldValues> {
  private eventBus: EventBus<TValues>
  private pluginRegistry: PluginRegistry<TValues>
  private options: FormOptions<TValues>
  private plugins: Map<string, any> = new Map()

  /**
   * @param options - Form options (`options.plugins` are installed last)
   * @param corePlugins - Plugins installed before `options.plugins`, so that
   *   user plugins can look up the core plugin APIs during `install()`
   */
  constructor(options: FormOptions<TValues>, corePlugins: Plugin<TValues>[] = []) {
    this.options = options
    // Errors from event handlers and plugin hooks go to the `error` event
    const reportError = (error: unknown, context: string) => this.emitError(error, context)
    this.eventBus = new EventBus<TValues>(reportError)
    this.pluginRegistry = new PluginRegistry<TValues>(this.eventBus, reportError)

    // Install core plugins first
    corePlugins.forEach((plugin) => this.registerPlugin(plugin))

    // Install user-provided plugins
    if (options.plugins && options.plugins.length > 0) {
      options.plugins.forEach((plugin) => this.registerPlugin(plugin))
    }
  }

  /**
   * Register a plugin
   * @param plugin - Plugin to register
   */
  registerPlugin(plugin: Plugin<TValues>): void {
    // Register with registry
    this.pluginRegistry.register(plugin)

    // Store plugin API if available (before install, so the plugin can
    // reach its own API through the kernel)
    if (plugin.api) {
      this.plugins.set(plugin.name, plugin.api)
    }

    // Install plugin
    let result: void | Promise<void>
    try {
      result = plugin.install(this)
    } catch (error) {
      // Roll back so the plugin can be registered again
      this.pluginRegistry.unregister(plugin.name)
      this.plugins.delete(plugin.name)
      throw error
    }

    // Async install: report failures instead of leaving an unhandled rejection
    if (result && typeof result.catch === 'function') {
      result.catch((error: unknown) => {
        this.emitError(error, `plugin:${plugin.name}:install`)
      })
    }
  }

  /**
   * Unregister a plugin
   * @param name - Plugin name
   */
  unregisterPlugin(name: string): void {
    const plugin = this.pluginRegistry.get(name)
    if (plugin) {
      try {
        const result = plugin.uninstall()
        if (result && typeof result.catch === 'function') {
          result.catch((error: unknown) => {
            this.emitError(error, `plugin:${name}:uninstall`)
          })
        }
      } catch (error) {
        this.emitError(error, `plugin:${name}:uninstall`)
      }

      this.pluginRegistry.unregister(name)
      this.plugins.delete(name)
    }
  }

  /**
   * Get a plugin by name
   * @param name - Plugin name
   * @returns Plugin API or undefined
   */
  getPlugin<P = any>(name: string): P | undefined {
    return this.plugins.get(name) as P | undefined
  }

  /**
   * List all registered plugins
   * @returns Array of plugin info
   */
  listPlugins(): PluginInfo[] {
    return this.pluginRegistry.list()
  }

  /**
   * Emit an event
   * @param event - Event to emit
   */
  emit(event: FormEvent<TValues>): void {
    this.eventBus.emit(event)
  }

  /**
   * Subscribe to an event
   * @param eventType - Event type
   * @param handler - Event handler
   * @returns Unsubscribe function
   */
  on<E extends EventType>(eventType: E, handler: EventHandler<E, TValues>): Unsubscribe {
    return this.eventBus.on(eventType, handler)
  }

  /**
   * Unsubscribe from an event
   * @param eventType - Event type
   * @param handler - Event handler
   */
  off<E extends EventType>(eventType: E, handler: EventHandler<E, TValues>): void {
    this.eventBus.off(eventType, handler)
  }

  /**
   * Destroy the kernel
   * Cleans up all plugins and listeners
   */
  destroy(): void {
    // Uninstall all plugins
    this.pluginRegistry.unregisterAll()

    // Clear event bus
    this.eventBus.clear()

    // Clear plugin APIs
    this.plugins.clear()
  }

  /**
   * Get form options
   * @returns Form options
   */
  getOptions(): FormOptions<TValues> {
    return this.options
  }

  /**
   * Run a transform hook (`beforeRegister`, `beforeValidate`, `afterValidate`,
   * `beforeSubmit`, `beforeReset`) through all plugins
   * @internal
   */
  pipeHook<T>(name: keyof PluginHooks<TValues>, value: T, ...extra: unknown[]): T {
    return this.pluginRegistry.pipeHook(name, value, ...extra)
  }

  /**
   * Run a notification hook (`afterRegister`, `afterSubmit`, `afterReset`,
   * `onErrorChange`) on all plugins
   * @internal
   */
  callHook(name: keyof PluginHooks<TValues>, ...args: unknown[]): void {
    this.pluginRegistry.callHook(name, ...args)
  }

  /**
   * Emit an `error` event (and log it when nobody listens)
   * @internal
   */
  emitError(error: unknown, context: string): void {
    const err = error instanceof Error ? error : new Error(String(error))
    if (this.eventBus.listenerCount('error') === 0) {
      console.error(`[FormKeeper] ${context}:`, err)
    }
    this.eventBus.emit({ type: 'error', error: err, context, timestamp: Date.now() })
  }

  /**
   * Get event bus (for plugins)
   * @internal
   */
  getEventBus(): EventBus<TValues> {
    return this.eventBus
  }
}
