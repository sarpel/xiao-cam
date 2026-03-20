import { EventEmitter } from 'node:events';

export interface AppEvent<T = unknown> {
  type: string;
  payload: T;
  timestamp: string;
}

export type EventCallback = (event: AppEvent) => void;

class EventBus {
  private readonly emitter = new EventEmitter();
  private readonly eventName = 'app-event';
  private readonly maxListeners = 100;

  constructor() {
    this.emitter.setMaxListeners(this.maxListeners);
  }

  emit<T>(type: string, payload: T): void {
    const event: AppEvent<T> = {
      type,
      payload,
      timestamp: new Date().toISOString(),
    };

    this.emitter.emit(this.eventName, event);
  }

  subscribe(callback: EventCallback): void {
    this.emitter.on(this.eventName, callback);
  }

  unsubscribe(callback: EventCallback): void {
    this.emitter.off(this.eventName, callback);
  }
}

export const eventBus = new EventBus();
