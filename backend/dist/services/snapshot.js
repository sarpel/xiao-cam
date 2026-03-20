import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { spawn } from 'node:child_process';
import dayjs from 'dayjs';
import { config } from '../config.js';
import { eventBus } from './event-bus.js';
class SnapshotService {
    timer = null;
    logger = null;
    init(logger) {
        this.logger = logger;
    }
    startPeriodicCapture() {
        if (this.timer) {
            return;
        }
        this.timer = setInterval(() => {
            void this.fetchAndSave();
        }, 60_000);
        void this.fetchAndSave();
    }
    stopPeriodicCapture() {
        if (this.timer) {
            clearInterval(this.timer);
            this.timer = null;
        }
    }
    async fetchAndSave() {
        const now = dayjs();
        const dateFolder = now.format('YYYY-MM-DD');
        const filename = `snap_${now.format('HH-mm-ss')}.jpg`;
        const directory = join(config.snapshotsDir, dateFolder);
        mkdirSync(directory, { recursive: true });
        const filePath = join(directory, filename);
        const response = await fetch(`http://${config.esp32Ip}/capture`);
        if (!response.ok) {
            throw new Error(`ESP32 snapshot failed with status ${response.status}`);
        }
        const arrayBuffer = await response.arrayBuffer();
        writeFileSync(filePath, Buffer.from(arrayBuffer));
        eventBus.emit('snapshot:captured', { filePath, dateFolder, filename });
        return { filePath, dateFolder, filename };
    }
    async generateThumbnail(recordingPath, thumbnailPath) {
        await new Promise((resolve, reject) => {
            const ffmpeg = spawn('ffmpeg', [
                '-i',
                recordingPath,
                '-vframes',
                '1',
                '-q:v',
                '5',
                '-vf',
                'scale=320:-1',
                thumbnailPath,
            ]);
            ffmpeg.on('exit', (code) => {
                if (code === 0) {
                    resolve();
                    return;
                }
                reject(new Error(`FFmpeg thumbnail generation failed with code ${code}`));
            });
            ffmpeg.on('error', (error) => {
                reject(error);
            });
        });
    }
}
export const snapshotService = new SnapshotService();
