import type { FastifyBaseLogger } from 'fastify';
import { config } from '../config.js';
import { eventBus } from './event-bus.js';

export interface Esp32Status {
  online: boolean;
  rssi: number | null;
  fps: number | null;
  heap: number | null;
  raw: Record<string, unknown> | null;
  checkedAt: string | null;
}

export interface Go2RtcHealth {
  online: boolean;
  streamCount: number;
  checkedAt: string | null;
}

class HealthService {
  private logger: FastifyBaseLogger | null = null;
  private intervalRef: NodeJS.Timeout | null = null;
  private esp32Status: Esp32Status = {
    online: false,
    rssi: null,
    fps: null,
    heap: null,
    raw: null,
    checkedAt: null,
  };

  private go2rtcHealth: Go2RtcHealth = {
    online: false,
    streamCount: 0,
    checkedAt: null,
  };

  init(logger: FastifyBaseLogger): void {
    this.logger = logger;
  }

  start(): void {
    if (this.intervalRef) {
      return;
    }

    this.intervalRef = setInterval(() => {
      void this.runChecks();
    }, 30_000);

    void this.runChecks();
  }

  stop(): void {
    if (this.intervalRef) {
      clearInterval(this.intervalRef);
      this.intervalRef = null;
    }
  }

  getEsp32Status(): Esp32Status {
    return this.esp32Status;
  }

  getGo2RtcHealth(): Go2RtcHealth {
    return this.go2rtcHealth;
  }

  private async runChecks(): Promise<void> {
    await Promise.all([this.checkEsp32(), this.checkGo2Rtc()]);
  }

  private async checkEsp32(): Promise<void> {
    const prevOnline = this.esp32Status.online;

    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 5_000);
      let res: Response;
      try {
        res = await fetch(`http://${config.esp32Ip}/status`, { signal: controller.signal });
      } finally {
        clearTimeout(timeoutId);
      }
      if (!res.ok) {
        throw new Error(`ESP32 status endpoint returned ${res.status}`);
      }

      const payload = (await res.json()) as Record<string, unknown>;
      const nextStatus: Esp32Status = {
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
    } catch (error) {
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

  private async checkGo2Rtc(): Promise<void> {
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 5_000);
      let res: Response;
      try {
        res = await fetch(`${config.go2rtcUrl}/api/streams`, { signal: controller.signal });
      } finally {
        clearTimeout(timeoutId);
      }
      if (!res.ok) {
        throw new Error(`go2rtc health endpoint returned ${res.status}`);
      }

      const payload = (await res.json()) as Record<string, unknown>;
      const streams = payload.streams;
      const streamCount = streams && typeof streams === 'object' ? Object.keys(streams).length : 0;

      this.go2rtcHealth = {
        online: true,
        streamCount,
        checkedAt: new Date().toISOString(),
      };
    } catch (error) {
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
