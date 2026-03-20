import cron from 'node-cron';
import { nanoid } from 'nanoid';
import { getDb } from '../db.js';
import { recorderService } from './recorder.js';
import { eventBus } from './event-bus.js';
class SchedulerService {
    jobs = new Map();
    logger = null;
    init(logger) {
        this.logger = logger;
    }
    start() {
        const db = getDb();
        const rows = db.prepare('SELECT * FROM schedules WHERE enabled = 1').all();
        for (const row of rows) {
            this.registerJob(row);
        }
    }
    stop() {
        for (const job of this.jobs.values()) {
            job.stop();
            job.destroy();
        }
        this.jobs.clear();
    }
    list() {
        const db = getDb();
        return db.prepare('SELECT * FROM schedules ORDER BY created_at DESC').all();
    }
    create(input) {
        const db = getDb();
        const id = nanoid();
        const now = new Date().toISOString();
        db.prepare(`INSERT INTO schedules (id, name, cron_start, duration_minutes, enabled, created_at, updated_at)
       VALUES (@id, @name, @cron_start, @duration_minutes, @enabled, @created_at, @updated_at)`).run({
            id,
            name: input.name,
            cron_start: input.cron_start,
            duration_minutes: input.duration_minutes,
            enabled: input.enabled,
            created_at: now,
            updated_at: now,
        });
        const row = db.prepare('SELECT * FROM schedules WHERE id = @id').get({ id });
        if (!row) {
            throw new Error('Failed to create schedule');
        }
        if (row.enabled === 1) {
            this.registerJob(row);
        }
        return row;
    }
    update(id, input) {
        const db = getDb();
        db.prepare(`UPDATE schedules
       SET name = @name, cron_start = @cron_start, duration_minutes = @duration_minutes,
           enabled = @enabled, updated_at = @updated_at
       WHERE id = @id`).run({
            id,
            name: input.name,
            cron_start: input.cron_start,
            duration_minutes: input.duration_minutes,
            enabled: input.enabled,
            updated_at: new Date().toISOString(),
        });
        const row = db.prepare('SELECT * FROM schedules WHERE id = @id').get({ id });
        if (!row) {
            throw new Error('Schedule not found');
        }
        this.unregisterJob(id);
        if (row.enabled === 1) {
            this.registerJob(row);
        }
        return row;
    }
    remove(id) {
        this.unregisterJob(id);
        const db = getDb();
        db.prepare('DELETE FROM schedules WHERE id = ?').run(id);
    }
    registerJob(schedule) {
        this.unregisterJob(schedule.id);
        const task = cron.schedule(schedule.cron_start, () => {
            void this.handleScheduleTrigger(schedule);
        });
        this.jobs.set(schedule.id, task);
    }
    unregisterJob(id) {
        const existing = this.jobs.get(id);
        if (!existing) {
            return;
        }
        existing.stop();
        existing.destroy();
        this.jobs.delete(id);
    }
    async handleScheduleTrigger(schedule) {
        const currentStatus = recorderService.status();
        if (currentStatus.state === 'recording') {
            this.logger?.warn({ scheduleId: schedule.id }, 'Skipping schedule trigger due to ongoing recording');
            return;
        }
        eventBus.emit('schedule:triggered', {
            scheduleId: schedule.id,
            name: schedule.name,
        });
        try {
            await recorderService.start();
            setTimeout(() => {
                void recorderService.stop();
            }, schedule.duration_minutes * 60_000);
        }
        catch (error) {
            this.logger?.error({ err: error, scheduleId: schedule.id }, 'Failed to run schedule');
        }
    }
}
export const schedulerService = new SchedulerService();
