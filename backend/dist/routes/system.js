import { exec } from 'node:child_process';
import { promisify } from 'node:util';
import { readFileSync, existsSync } from 'node:fs';
import { execSync } from 'node:child_process';
import { join } from 'node:path';
import dayjs from 'dayjs';
import { config } from '../config.js';
import { requireAuth } from '../middleware/auth.js';
import { healthService } from '../services/health.js';
import { recorderService } from '../services/recorder.js';
import { schedulerService } from '../services/scheduler.js';
const execAsync = promisify(exec);
function getDiskInfo(targetPath) {
    const output = execSync(`df -k "${targetPath}" | tail -1`).toString().trim();
    const parts = output.split(/\s+/);
    const totalMb = Number(((Number(parts[1]) || 0) / 1024).toFixed(2));
    const usedMb = Number(((Number(parts[2]) || 0) / 1024).toFixed(2));
    const freeMb = Number(((Number(parts[3]) || 0) / 1024).toFixed(2));
    return { totalMb, usedMb, freeMb };
}
export async function systemRoutes(app) {
    app.addHook('preHandler', requireAuth);
    app.get('/status', async (_request, reply) => {
        try {
            const esp32 = healthService.getEsp32Status();
            const go2rtc = healthService.getGo2RtcHealth();
            const recorder = recorderService.status();
            const schedules = schedulerService.list();
            const disk = getDiskInfo(config.recordingsDir);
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
        }
        catch (error) {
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
        }
        catch (error) {
            app.log.error({ err: error }, 'ESP32 status proxy failed');
            reply.code(502).send({ error: 'Unable to reach ESP32', statusCode: 502 });
        }
    });
    app.post('/restart-go2rtc', async (request, reply) => {
        try {
            await execAsync('systemctl restart go2rtc');
            reply.send({ ok: true });
        }
        catch (error) {
            request.log.error({ err: error }, 'go2rtc restart failed');
            reply.code(500).send({ error: 'Failed to restart go2rtc', statusCode: 500 });
        }
    });
    app.get('/logs', async (_request, reply) => {
        try {
            const logPath = join(config.dataDir, 'backend.log');
            if (!existsSync(logPath)) {
                reply.send({ lines: [] });
                return;
            }
            const content = readFileSync(logPath, 'utf8');
            const lines = content.split('\n').filter((line) => line.length > 0);
            reply.send({ lines: lines.slice(-100) });
        }
        catch (error) {
            app.log.error({ err: error }, 'Failed reading logs');
            reply.code(500).send({ error: 'Unable to read logs', statusCode: 500 });
        }
    });
}
