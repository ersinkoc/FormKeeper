/**
 * Event Bus
 * Central event system for form and plugin communication
 */

import type { EventType, FormEvent, EventHandler, Unsubscribe, FieldValues } from '../types'

/** Receives errors thrown (or rejected) by event handlers */
export type ErrorReporter = (error: unknown, context: string) => void

/**
 * Event bus for managing form events
 */
export class EventBus<TValues extends FieldValues = FieldValues> {
  private listeners: Map<EventType, Set<EventHandler<any, TValues>>> = new Map()

  /**
   * @param reportError - Where handler errors go (the kernel's `error` event).
   *   Errors from `error` handlers themselves are logged, never re-reported.
   */
  constructor(private readonly reportError?: ErrorReporter) {}

  /**
   * Subscribe to an event
   * @param eventType - Event type to listen for
   * @param handler - Handler function
   * @returns Unsubscribe function
   */
  on<E extends EventType>(eventType: E, handler: EventHandler<E, TValues>): Unsubscribe {
    if (!this.listeners.has(eventType)) {
      this.listeners.set(eventType, new Set())
    }

    const handlers = this.listeners.get(eventType)!
    handlers.add(handler as EventHandler<any, TValues>)

    // Return unsubscribe function
    return () => this.off(eventType, handler)
  }

  /**
   * Unsubscribe from an event
   * @param eventType - Event type to stop listening for
   * @param handler - Handler function to remove
   */
  off<E extends EventType>(eventType: E, handler: EventHandler<E, TValues>): void {
    const handlers = this.listeners.get(eventType)
    if (handlers) {
      handlers.delete(handler as EventHandler<any, TValues>)
    }
  }

  /**
   * Emit an event
   * @param event - Event to emit
   */
  emit(event: FormEvent<TValues>): void {
    const handlers = this.listeners.get(event.type)
    if (!handlers || handlers.size === 0) {
      return
    }

    // Call all handlers, catching errors to prevent one handler from breaking others.
    // Iterate over a snapshot so handlers added during this emit are not called
    // for it (and cannot loop forever).
    Array.from(handlers).forEach((handler) => {
      try {
        const result: unknown = handler(event as any)
        // An async handler's rejection is reported, not left unhandled
        if (result && typeof (result as Promise<unknown>).then === 'function') {
          ;(result as Promise<unknown>).then(undefined, (error: unknown) =>
            this.handlerFailed(event.type, error)
          )
        }
      } catch (error) {
        this.handlerFailed(event.type, error)
      }
    })
  }

  private handlerFailed(type: EventType, error: unknown): void {
    if (type === 'error' || !this.reportError) {
      console.error(`[FormKeeper] Error in event handler for ${type}:`, error)
      return
    }
    this.reportError(error, `event:${type}`)
  }

  /**
   * Clear all listeners
   */
  clear(): void {
    this.listeners.clear()
  }

  /**
   * Get number of listeners for an event type
   * @param eventType - Event type
   * @returns Number of listeners
   */
  listenerCount(eventType: EventType): number {
    return this.listeners.get(eventType)?.size ?? 0
  }
}
