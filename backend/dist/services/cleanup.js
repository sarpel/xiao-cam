import cron from 'node-cron';
import { rmSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { execSync } from 'node:child_process';
import dayjs from 'dayjs';
import { config } from '../config.js';
import { getDb } from '../db.js';
import { eventBus } from './event-bus.js';
class CleanupService {
    job = null;
    logger = null;
    init(logger) {
        this.logger = logger;
    }
    start() {
        if (this.job) {
            return;
        }
        this.job = cron.schedule('0 * * * *', () => {
            void this.run();
        });
        void this.run();
    }
    stop() {
        if (!this.job) {
            return;
        }
        this.job.stop();
        this.job.destroy();
        this.job = null;
    }
    async run() {
        try {
            this.deleteOldRecordings();
            this.deleteOrphanedThumbnails();
            this.removeEmptyDateDirectories(config.recordingsDir);
            this.removeEmptyDateDirectories(config.snapshotsDir);
            this.checkDiskWarning();
        }
        catch (error) {
            this.logger?.error({ err: error }, 'Cleanup task failed');
        }
    }
    deleteOldRecordings() {
        const cutoff = dayjs().subtract(config.retentionDays, 'day');
        const db = getDb();
        const rows = db
            .prepare('SELECT id, file_path, date_folder FROM recordings WHERE start_time < @cutoff')
            .all({ cutoff: cutoff.toISOString() });
        const deleteStmt = db.prepare('DELETE FROM recordings WHERE id = ?');
        for (const row of rows) {
            try {
                if (existsSync(row.file_path)) {
                    rmSync(row.file_path, { force: true });
                    this.logger?.info({ file: row.file_path }, 'Deleted old recording file');
                }
            }
            catch (error) {
                this.logger?.warn({ err: error, file: row.file_path }, 'Failed deleting old recording file');
            }
            deleteStmt.run(row.id);
            this.logger?.info({ recordingId: row.id }, 'Deleted old recording DB row');
        }
    }
    deleteOrphanedThumbnails() {
        const recordingsRoot = config.recordingsDir;
        const dateFolders = this.safeReadDir(recordingsRoot);
        for (const dateFolder of dateFolders) {
            const recordingsDatePath = join(recordingsRoot, dateFolder);
            const snapshotFiles = this.safeReadDir(recordingsDatePath).filter((file) => file.endsWith('.jpg'));
            for (const snapFile of snapshotFiles) {
                if (!snapFile.startsWith('thumb_')) {
                    continue;
                }
                const base = snapFile.replace(/^thumb_/, '').replace(/\.jpg$/, '.mp4');
                const expectedRecording = join(recordingsDatePath, base);
                if (!existsSync(expectedRecording)) {
                    const thumbPath = join(recordingsDatePath, snapFile);
                    rmSync(thumbPath, { force: true });
                    this.logger?.info({ file: thumbPath }, 'Deleted orphaned thumbnail');
                }
            }
        }
    }
    removeEmptyDateDirectories(root) {
        const folders = this.safeReadDir(root);
        for (const folder of folders) {
            const fullPath = join(root, folder);
            try {
                const stat = statSync(fullPath);
                if (!stat.isDirectory()) {
                    continue;
                }
                const files = this.safeReadDir(fullPath);
                if (files.length === 0) {
                    rmSync(fullPath, { recursive: true, force: true });
                    this.logger?.info({ folder: fullPath }, 'Removed empty date directory');
                }
            }
            catch (error) {
                this.logger?.warn({ err: error, path: fullPath }, 'Failed processing directory cleanup');
            }
        }
    }
    checkDiskWarning() {
        const disk = this.getDiskInfo(config.recordingsDir);
        const availableGb = disk.availableBytes / (1024 ** 3);
        if (availableGb < config.diskWarningGb) {
            eventBus.emit('disk:warning', {
                availableGb,
                thresholdGb: config.diskWarningGb,
            });
            this.logger?.warn({ availableGb, thresholdGb: config.diskWarningGb }, 'Disk space below warning threshold');
        }
    }
    getDiskInfo(targetPath) {
        const output = execSync(`df -k "${targetPath}" | tail -1`).toString().trim();
        const parts = output.split(/\s+/);
        const totalKb = Number(parts[1]) || 0;
        const usedKb = Number(parts[2]) || 0;
        const availKb = Number(parts[3]) || 0;
        return {
            totalBytes: totalKb * 1024,
            usedBytes: usedKb * 1024,
            availableBytes: availKb * 1024,
        };
    }
    safeReadDir(path) {
        try {
            return readdirSync(path);
        }
        catch {
            return [];
        }
    }
}
export const cleanupService = new CleanupService();
