/**
 * Plugin Registry
 * Manages plugin lifecycle and hook execution
 */

import type { Plugin, PluginHooks, PluginInfo, FieldValues, Unsubscribe } from '../types'
import type { EventBus } from './event-bus'

type HookName = keyof PluginHooks<any>

/**
 * Plugin registry for managing form plugins
 */
export class PluginRegistry<TValues extends FieldValues = FieldValues> {
  private plugins: Map<string, Plugin<TValues>> = new Map()
  private subscriptions: Map<string, Unsubscribe[]> = new Map()
  private eventBus: EventBus<TValues>

  constructor(eventBus: EventBus<TValues>) {
    this.eventBus = eventBus
  }

  /**
   * Register a plugin
   * @param plugin - Plugin to register
   */
  register(plugin: Plugin<TValues>): void {
    if (this.plugins.has(plugin.name)) {
      throw new Error(`Plugin "${plugin.name}" is already registered`)
    }

    this.plugins.set(plugin.name, plugin)

    // Register plugin hooks with event bus
    this.registerHooks(plugin)
  }

  /**
   * Unregister a plugin (removes its hook subscriptions)
   * @param name - Plugin name
   */
  unregister(name: string): void {
    this.subscriptions.get(name)?.forEach((unsubscribe) => unsubscribe())
    this.subscriptions.delete(name)
    this.plugins.delete(name)
  }

  /**
   * Unregister all plugins in reverse order
   */
  unregisterAll(): void {
    // Get plugins in reverse order for cleanup
    const pluginsArray = Array.from(this.plugins.values()).reverse()

    pluginsArray.forEach((plugin) => {
      try {
        const result = plugin.uninstall()
        if (result && typeof (result as Promise<void>).catch === 'function') {
          ;(result as Promise<void>).catch((error) => {
            console.error(`Error uninstalling plugin "${plugin.name}":`, error)
          })
        }
      } catch (error) {
        console.error(`Error uninstalling plugin "${plugin.name}":`, error)
      }
      this.unregister(plugin.name)
    })

    this.plugins.clear()
  }

  /**
   * Get a plugin by name
   * @param name - Plugin name
   * @returns Plugin or undefined
   */
  get(name: string): Plugin<TValues> | undefined {
    return this.plugins.get(name)
  }

  /**
   * List all registered plugins
   * @returns Array of plugin info
   */
  list(): PluginInfo[] {
    return Array.from(this.plugins.values()).map((plugin) => ({
      name: plugin.name,
      version: plugin.version,
      type: plugin.type,
      enabled: true,
    }))
  }

  /**
   * Pass a value through every plugin's transform hook, in registration order.
   * A hook returning `undefined` leaves the value unchanged.
   */
  pipeHook<T>(name: HookName, value: T, ...extra: unknown[]): T {
    let current = value
    for (const plugin of Array.from(this.plugins.values())) {
      const hook = plugin.hooks?.[name] as ((...args: unknown[]) => unknown) | undefined
      if (typeof hook !== 'function') continue
      const result = hook(current, ...extra)
      if (result === false) return false as T
      if (result !== undefined) current = result as T
    }
    return current
  }

  /**
   * Call a notification hook on every plugin. Errors are reported, not thrown.
   */
  callHook(name: HookName, ...args: unknown[]): void {
    for (const plugin of Array.from(this.plugins.values())) {
      const hook = plugin.hooks?.[name] as ((...a: unknown[]) => unknown) | undefined
      if (typeof hook !== 'function') continue
      try {
        hook(...args)
      } catch (error) {
        console.error(`Error in "${String(name)}" hook of plugin "${plugin.name}":`, error)
      }
    }
  }

  /**
   * Register plugin hooks with event bus
   * @param plugin - Plugin with hooks
   */
  private registerHooks(plugin: Plugin<TValues>): void {
    if (!plugin.hooks) return

    const { hooks } = plugin
    const subs: Unsubscribe[] = []

    // Map value change hook to change event
    if (hooks.onValueChange) {
      subs.push(
        this.eventBus.on('change', (event) => {
          hooks.onValueChange!(event.name, event.value, event.prevValue)
        })
      )
    }

    // Map state change hook to state-change event
    if (hooks.onStateChange) {
      subs.push(
        this.eventBus.on('state-change', (event) => {
          hooks.onStateChange!(event.state)
        })
      )
    }

    this.subscriptions.set(plugin.name, subs)
  }
}
