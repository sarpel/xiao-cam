import { EventEmitter } from 'node:events';
class EventBus {
    emitter = new EventEmitter();
    eventName = 'app-event';
    emit(type, payload) {
        const event = {
            type,
            payload,
            timestamp: new Date().toISOString(),
        };
        this.emitter.emit(this.eventName, event);
    }
    subscribe(callback) {
        this.emitter.on(this.eventName, callback);
    }
    unsubscribe(callback) {
        this.emitter.off(this.eventName, callback);
    }
}
export const eventBus = new EventBus();
