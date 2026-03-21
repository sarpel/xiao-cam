import { mkdirSync } from 'node:fs';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { spawn } from 'node:child_process';
import dayjs from 'dayjs';
import type { FastifyBaseLogger } from 'fastify';
import { config } from '../config.js';
import { eventBus } from './event-bus.js';

export interface SnapshotResult {
  filePath: string;
  dateFolder: string;
  filename: string;
}

class SnapshotService {
  private timer: NodeJS.Timeout | null = null;
  private logger: FastifyBaseLogger | null = null;

  init(logger: FastifyBaseLogger): void {
    this.logger = logger;
  }

  startPeriodicCapture(): void {
    if (this.timer) {
      return;
    }

    this.timer = setInterval(() => {
      void this.captureForSchedule();
    }, 60_000);

    void this.captureForSchedule();
  }

  stopPeriodicCapture(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  async fetchAndSave(): Promise<SnapshotResult> {
    const now = dayjs();
    const dateFolder = now.format('YYYY-MM-DD');
    const filename = `snap_${now.format('HH-mm-ss')}.jpg`;
    const directory = join(config.snapshotsDir, dateFolder);
    mkdirSync(directory, { recursive: true });
    const filePath = join(directory, filename);

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 5_000);
    try {
      const response = await fetch(`http://${config.esp32Ip}/capture`, { signal: controller.signal });
      if (!response.ok) {
        throw new Error(`ESP32 snapshot failed with status ${response.status}`);
      }

      const arrayBuffer = await response.arrayBuffer();
      await writeFile(filePath, Buffer.from(arrayBuffer));

      eventBus.emit('snapshot:captured', { filePath, dateFolder, filename });

      return { filePath, dateFolder, filename };
    } catch (error) {
      this.logger?.warn({ err: error }, 'Snapshot capture failed');
      throw error;
    } finally {
      clearTimeout(timeoutId);
    }
  }

  private async captureForSchedule(): Promise<void> {
    try {
      await this.fetchAndSave();
    } catch {
      // fetchAndSave already logs details; periodic capture should never crash process
    }
  }

  async generateThumbnail(recordingPath: string, thumbnailPath: string): Promise<void> {
    await new Promise<void>((resolve, reject) => {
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

      ffmpeg.on('exit', (code: number | null) => {
        if (code === 0) {
          resolve();
          return;
        }
        reject(new Error(`FFmpeg thumbnail generation failed with code ${code}`));
      });

      ffmpeg.on('error', (error: Error) => {
        reject(error);
      });
    });
  }
}

export const snapshotService = new SnapshotService();
