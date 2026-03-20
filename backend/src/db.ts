import Database from 'better-sqlite3';
import { join } from 'node:path';
import { config, ensureDataDirectories } from './config.js';

export interface UserRow {
  id: string;
  username: string;
  password_hash: string;
  created_at: string;
}

export interface RecordingRow {
  id: string;
  filename: string;
  date_folder: string;
  file_path: string;
  start_time: string;
  duration_sec: number | null;
  file_size_bytes: number | null;
  has_audio: number;
  created_at: string;
}

export interface ScheduleRow {
  id: string;
  name: string;
  cron_start: string;
  duration_minutes: number;
  enabled: number;
  created_at: string;
  updated_at: string;
}

let dbInstance: Database.Database | null = null;

const schemaSql = `
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  username TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS recordings (
  id TEXT PRIMARY KEY,
  filename TEXT NOT NULL,
  date_folder TEXT NOT NULL,
  file_path TEXT NOT NULL,
  start_time TEXT NOT NULL,
  duration_sec INTEGER,
  file_size_bytes INTEGER,
  has_audio INTEGER DEFAULT 0,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_recordings_date_folder ON recordings(date_folder);
CREATE INDEX IF NOT EXISTS idx_recordings_start_time ON recordings(start_time);

CREATE TABLE IF NOT EXISTS schedules (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  cron_start TEXT NOT NULL,
  duration_minutes INTEGER NOT NULL,
  enabled INTEGER DEFAULT 1,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP
);

-- Index for enabled schedules
CREATE INDEX IF NOT EXISTS idx_schedules_enabled ON schedules(enabled);
`;

export function initDb(): Database.Database {
  if (dbInstance) {
    return dbInstance;
  }

  ensureDataDirectories();
  const dbPath = join(config.dataDir, 'camapp.db');
  const db = new Database(dbPath);
  db.pragma('journal_mode = WAL');
  db.exec(schemaSql);

  dbInstance = db;
  return db;
}

export function getDb(): Database.Database {
  if (!dbInstance) {
    throw new Error('Database not initialized. Call initDb() first.');
  }

  return dbInstance;
}

export function closeDb(): void {
  if (dbInstance) {
    dbInstance.close();
    dbInstance = null;
  }
}
