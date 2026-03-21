import { spawn, type ChildProcessByStdio } from 'node:child_process';
import type { Writable, Readable } from 'node:stream';
import { mkdirSync, readdirSync, statSync } from 'node:fs';
import { basename, join } from 'node:path';
import dayjs from 'dayjs';
import { nanoid } from 'nanoid';
import type { FastifyBaseLogger } from 'fastify';
import { config } from '../config.js';
import { getDb } from '../db.js';
import { eventBus } from './event-bus.js';

export type RecorderState = 'recording' | 'idle' | 'error';

export interface RecorderStatus {
  state: RecorderState;
  since: string | null;
  file: string | null;
  pid: number | null;
}

interface RetryWindow {
  count: number;
  startedAt: number;
}

class RecorderService {
  private ffmpegProcess: ChildProcessByStdio<Writable, Readable, Readable> | null = null;
  private state: RecorderState = 'idle';
  private since: string | null = null;
  private activeDateFolder: string | null = null;
  private logger: FastifyBaseLogger | null = null;
  private manualStop = false;
  private retryWindow: RetryWindow = { count: 0, startedAt: 0 };
  private retryTimeout: NodeJS.Timeout | null = null;
  private currentFile: string | null = null;

  init(logger: FastifyBaseLogger): void {
    this.logger = logger;
  }

  async start(): Promise<void> {
    if (this.state === 'recording') {
      throw new Error('Recorder is already running');
    }

    const now = dayjs();
    const dateFolder = now.format('YYYY-MM-DD');
    const folderPath = join(config.recordingsDir, dateFolder);
    mkdirSync(folderPath, { recursive: true });

    this.activeDateFolder = dateFolder;
    this.manualStop = false;

    const outputPattern = join(config.recordingsDir, '%Y-%m-%d', 'rec_%H-%M-%S.mp4');
    const args = [
      '-rtsp_transport',
      'tcp',
      '-i',
      'rtsp://127.0.0.1:8554/esp32cam_full',
      '-c:v',
      'copy',
      '-c:a',
      'copy',
      '-f',
      'segment',
      '-segment_time',
      '3600',
      '-segment_format',
      'mp4',
      '-reset_timestamps',
      '1',
      '-strftime',
      '1',
      '-movflags',
      '+faststart',
      outputPattern,
    ];

    this.ffmpegProcess = spawn('ffmpeg', args, {
      stdio: ['pipe', 'pipe', 'pipe'],
    });

    this.state = 'recording';
    this.since = new Date().toISOString();
    this.currentFile = outputPattern;

    eventBus.emit('recorder:started', {
      since: this.since,
      pid: this.ffmpegProcess.pid ?? null,
    });
    eventBus.emit('recorder:state', this.status());

    this.logger?.info({ pid: this.ffmpegProcess.pid }, 'Recorder started');

    const ffmpegStderr = this.ffmpegProcess.stderr;
    ffmpegStderr.on('data', (buffer: Buffer) => {
      const text = buffer.toString();
      const openingMatch = /Opening '([^']+\.mp4)' for writing/.exec(text);
      if (openingMatch && openingMatch[1]) {
        void this.insertSegmentMetadata(openingMatch[1]);
      }

      if (/error/i.test(text)) {
        this.logger?.error({ ffmpeg: text.trim() }, 'FFmpeg reported error output');
      }
    });

    const ffmpegProcess = this.ffmpegProcess;

    ffmpegProcess.on('error', (error: Error) => {
      this.state = 'error';
      this.logger?.error({ err: error }, 'Recorder process error');
      eventBus.emit('recorder:error', { message: error.message });
    });

    ffmpegProcess.on('exit', (code: number | null, signal: NodeJS.Signals | null) => {
      this.logger?.warn({ code, signal, manualStop: this.manualStop }, 'Recorder process exited');
      this.ffmpegProcess = null;
      this.currentFile = null;

      if (this.manualStop) {
        this.state = 'idle';
        this.since = null;
        this.retryWindow = { count: 0, startedAt: 0 };
        eventBus.emit('recorder:stopped', { code, signal });
        eventBus.emit('recorder:state', this.status());
        return;
      }

      this.state = 'error';
      eventBus.emit('recorder:error', { code, signal, message: 'Unexpected recorder exit' });
      eventBus.emit('recorder:state', this.status());
      void this.handleCrashRestart();
    });
  }

  async stop(): Promise<void> {
    if (!this.ffmpegProcess || this.state !== 'recording') {
      return;
    }

    this.manualStop = true;

    await new Promise<void>((resolve) => {
      const processRef = this.ffmpegProcess;
      if (!processRef) {
        resolve();
        return;
      }

      const timeout = setTimeout(() => {
        if (processRef.exitCode === null) {
          processRef.kill('SIGKILL');
        }
      }, 5_000);

      processRef.once('exit', () => {
        clearTimeout(timeout);
        resolve();
      });

      processRef.kill('SIGINT');
    });
  }

  status(): RecorderStatus {
    return {
      state: this.state,
      since: this.since,
      file: this.currentFile,
      pid: this.ffmpegProcess?.pid ?? null,
    };
  }

  async shutdown(): Promise<void> {
    if (this.retryTimeout) {
      clearTimeout(this.retryTimeout);
      this.retryTimeout = null;
    }
    await this.stop();
  }

  private async handleCrashRestart(): Promise<void> {
    const nowMs = Date.now();
    if (nowMs - this.retryWindow.startedAt > 5 * 60_000) {
      this.retryWindow = { count: 0, startedAt: nowMs };
    }

    if (this.retryWindow.startedAt === 0) {
      this.retryWindow.startedAt = nowMs;
    }

    this.retryWindow.count += 1;
    if (this.retryWindow.count > 5) {
      this.logger?.error('Recorder exceeded crash restart threshold');
      return;
    }

    const delayMs = Math.min(2 ** (this.retryWindow.count - 1) * 1000, 30_000);
    this.logger?.warn({ retry: this.retryWindow.count, delayMs }, 'Scheduling recorder restart');

    await new Promise<void>((resolve) => {
      this.retryTimeout = setTimeout(() => {
        this.retryTimeout = null;
        resolve();
      }, delayMs);
    });

    try {
      await this.start();
    } catch (error) {
      this.logger?.error({ err: error }, 'Failed to restart recorder');
    }
  }

  private async insertSegmentMetadata(filePath: string): Promise<void> {
    try {
      const normalizedPath = filePath;
      const dateFolder = basename(join(normalizedPath, '..'));
      const filename = basename(normalizedPath);
      const stat = statSync(normalizedPath);

      const db = getDb();
      db.prepare(
        `INSERT INTO recordings (id, filename, date_folder, file_path, start_time, duration_sec, file_size_bytes, has_audio)
         VALUES (@id, @filename, @date_folder, @file_path, @start_time, @duration_sec, @file_size_bytes, @has_audio)`
      ).run({
        id: nanoid(),
        filename,
        date_folder: dateFolder,
        file_path: normalizedPath,
        start_time: dayjs().toISOString(),
        duration_sec: null,
        file_size_bytes: stat.size,
        has_audio: 1,
      });

      eventBus.emit('recording:segment', {
        filename,
        dateFolder,
      });
    } catch (error) {
      this.logger?.error({ err: error, filePath }, 'Failed inserting recording segment metadata');
    }
  }

  refreshMetadataForDate(dateFolder: string): void {
    const folderPath = join(config.recordingsDir, dateFolder);
    let files: string[] = [];

    try {
      files = readdirSync(folderPath).filter((entry) => entry.endsWith('.mp4'));
    } catch {
      return;
    }

    const db = getDb();

    // Fetch all known filenames for this date in one query to avoid N+1 pattern.
    const knownRows = db
      .prepare<{ date_folder: string }, { filename: string }>(
        'SELECT filename FROM recordings WHERE date_folder = @date_folder'
      )
      .all({ date_folder: dateFolder });
    const knownFilenames = new Set(knownRows.map((r) => r.filename));

    const insertStmt = db.prepare(
      `INSERT INTO recordings (id, filename, date_folder, file_path, start_time, duration_sec, file_size_bytes, has_audio)
       VALUES (@id, @filename, @date_folder, @file_path, @start_time, @duration_sec, @file_size_bytes, @has_audio)`
    );

    for (const file of files) {
      if (knownFilenames.has(file)) {
        continue;
      }

      const path = join(folderPath, file);
      const stat = statSync(path);
      insertStmt.run({
        id: nanoid(),
        filename: file,
        date_folder: dateFolder,
        file_path: path,
        start_time: dayjs(stat.mtime).toISOString(),
        duration_sec: null,
        file_size_bytes: stat.size,
        has_audio: 1,
      });
    }
  }
}

export const recorderService = new RecorderService();
