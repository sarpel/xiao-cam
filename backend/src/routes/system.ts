import { execFile, type ExecFileException } from 'node:child_process';
import { promisify } from 'node:util';
import { open, stat } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import dayjs from 'dayjs';
import type { FastifyInstance } from 'fastify';
import { config } from '../config.js';
import { requireAuth } from '../middleware/auth.js';
import { healthService } from '../services/health.js';
import { recorderService } from '../services/recorder.js';
import { schedulerService } from '../services/scheduler.js';

const execFileAsync = promisify(execFile);

// Cache disk info to avoid forking df on every /status poll (frontend polls every 5s).
let diskInfoCache: { totalMb: number; usedMb: number; freeMb: number } | null = null;
let diskInfoCachedAt = 0;
const DISK_CACHE_TTL_MS = 30_000;

async function getDiskInfo(targetPath: string): Promise<{ totalMb: number; usedMb: number; freeMb: number }> {
  const now = Date.now();
  if (diskInfoCache && now - diskInfoCachedAt < DISK_CACHE_TTL_MS) {
    return diskInfoCache;
  }
  const { stdout } = await execFileAsync('df', ['-k', targetPath]);
  const line = stdout.toString().trim().split('\n').pop() ?? '';
  const parts = line.split(/\s+/);
  const totalMb = Number(((Number(parts[1]) || 0) / 1024).toFixed(2));
  const usedMb = Number(((Number(parts[2]) || 0) / 1024).toFixed(2));
  const freeMb = Number(((Number(parts[3]) || 0) / 1024).toFixed(2));
  diskInfoCache = { totalMb, usedMb, freeMb };
  diskInfoCachedAt = now;
  return diskInfoCache;
}

export async function systemRoutes(app: FastifyInstance): Promise<void> {
  app.addHook('preHandler', requireAuth);

  app.get('/status', async (_request, reply) => {
    try {
      const esp32 = healthService.getEsp32Status();
      const go2rtc = healthService.getGo2RtcHealth();
      const recorder = recorderService.status();
      const schedules = schedulerService.list();
      const disk = await getDiskInfo(config.recordingsDir);

      reply.send({
        esp32,
        go2rtc,
        recorder,
        disk,
        schedules: {
          total: schedules.length,
          enabled: schedules.filter((s) => s.enabled === 1).length,
        },
        uptime_sec: process.uptime(),
        now: dayjs().toISOString(),
      });
    } catch (error) {
      app.log.error({ err: error }, 'Failed to aggregate system status');
      reply.code(500).send({ error: 'Unable to get system status', statusCode: 500 });
    }
  });

  app.get('/esp32', async (_request, reply) => {
    try {
      const response = await fetch(`http://${config.esp32Ip}/status`);
      if (!response.ok) {
        reply.code(response.status).send({ error: 'ESP32 status unavailable', statusCode: response.status });
        return;
      }

      reply.send(await response.json());
    } catch (error) {
      app.log.error({ err: error }, 'ESP32 status proxy failed');
      reply.code(502).send({ error: 'Unable to reach ESP32', statusCode: 502 });
    }
  });

  app.post('/restart-go2rtc', async (request, reply) => {
    try {
      await execFileAsync('systemctl', ['restart', 'go2rtc']);
      reply.send({ ok: true });
    } catch (error) {
      request.log.error({ err: error }, 'go2rtc restart failed');
      reply.code(500).send({ error: 'Failed to restart go2rtc', statusCode: 500 });
    }
  });

  app.get('/logs', async (_request, reply) => {
    try {
      const logPath = join(config.dataDir, 'backend.log');
      if (!existsSync(logPath)) {
        reply.send({ lines: [] as string[] });
        return;
      }

      // Read only the last 64 KB to avoid loading the entire log file into memory.
      const TAIL_BYTES = 64 * 1024;
      const fileStat = await stat(logPath);
      const readStart = Math.max(0, fileStat.size - TAIL_BYTES);
      const readLength = fileStat.size - readStart;

      const fd = await open(logPath, 'r');
      try {
        const buf = Buffer.alloc(readLength);
        await fd.read(buf, 0, readLength, readStart);
        const content = buf.toString('utf8');
        let lines = content.split('\n').filter((line) => line.length > 0);
        // Dosyanın ortasından okuduysak, ilk satır muhtemelen kesik
        if (readStart > 0 && lines.length > 0) {
          lines = lines.slice(1);
        }
        reply.send({ lines: lines.slice(-100) });
      } finally {
        await fd.close();
      }
    } catch (error) {
      app.log.error({ err: error }, 'Failed reading logs');
      reply.code(500).send({ error: 'Unable to read logs', statusCode: 500 });
    }
  });
}
