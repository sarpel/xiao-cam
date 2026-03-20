import { config } from '../config.js';
import { eventBus } from './event-bus.js';
class HealthService {
    logger = null;
    intervalRef = null;
    esp32Status = {
        online: false,
        rssi: null,
        fps: null,
        heap: null,
        raw: null,
        checkedAt: null,
    };
    go2rtcHealth = {
        online: false,
        streamCount: 0,
        checkedAt: null,
    };
    init(logger) {
        this.logger = logger;
    }
    start() {
        if (this.intervalRef) {
            return;
        }
        this.intervalRef = setInterval(() => {
            void this.runChecks();
        }, 30_000);
        void this.runChecks();
    }
    stop() {
        if (this.intervalRef) {
            clearInterval(this.intervalRef);
            this.intervalRef = null;
        }
    }
    getEsp32Status() {
        return this.esp32Status;
    }
    getGo2RtcHealth() {
        return this.go2rtcHealth;
    }
    async runChecks() {
        await Promise.all([this.checkEsp32(), this.checkGo2Rtc()]);
    }
    async checkEsp32() {
        const prevOnline = this.esp32Status.online;
        try {
            const res = await fetch(`http://${config.esp32Ip}/status`);
            if (!res.ok) {
                throw new Error(`ESP32 status endpoint returned ${res.status}`);
            }
            const payload = (await res.json());
            const nextStatus = {
                online: true,
                rssi: typeof payload.rssi === 'number' ? payload.rssi : null,
                fps: typeof payload.fps === 'number' ? payload.fps : null,
                heap: typeof payload.heap === 'number' ? payload.heap : null,
                raw: payload,
                checkedAt: new Date().toISOString(),
            };
            this.esp32Status = nextStatus;
            if (!prevOnline && nextStatus.online) {
                eventBus.emit('esp32:online', nextStatus);
            }
        }
        catch (error) {
            this.esp32Status = {
                ...this.esp32Status,
                online: false,
                checkedAt: new Date().toISOString(),
            };
            if (prevOnline) {
                eventBus.emit('esp32:offline', {
                    checkedAt: this.esp32Status.checkedAt,
                });
            }
            this.logger?.warn({ err: error }, 'ESP32 health check failed');
        }
    }
    async checkGo2Rtc() {
        try {
            const res = await fetch(`${config.go2rtcUrl}/api/streams`);
            if (!res.ok) {
                throw new Error(`go2rtc health endpoint returned ${res.status}`);
            }
            const payload = (await res.json());
            const streams = payload.streams;
            const streamCount = streams && typeof streams === 'object' ? Object.keys(streams).length : 0;
            this.go2rtcHealth = {
                online: true,
                streamCount,
                checkedAt: new Date().toISOString(),
            };
        }
        catch (error) {
            this.go2rtcHealth = {
                online: false,
                streamCount: 0,
                checkedAt: new Date().toISOString(),
            };
            this.logger?.warn({ err: error }, 'go2rtc health check failed');
        }
    }
}
export const healthService = new HealthService();
